"""Drafts a job's requirements and screening assessment from its description.

The language model writes the draft when one is reachable. Its JSON is never
trusted: requirements are cleaned and capped, questions go through
``assessment_schema.repair_questions`` and anything malformed is dropped.

Drafting must not fail because a model is down or wrote rubbish, so each half
of the draft falls back independently to a rule-based version: requirements
taken from the description's own requirement lines and detected skills, and an
assessment assembled from ``question_bank``. The recruiter reviews and edits
the result either way; nothing here is saved.
"""
from __future__ import annotations

import logging
import re

from nlp.skill_extractor import get_skill_extractor
from rag.pipeline import split_requirements
from services import prompts, question_bank
from services.assessment_schema import (
    DEFAULT_POINTS,
    DEFAULT_TIME_LIMIT_MINUTES,
    QUESTION_MCQ,
    QUESTION_SHORT,
    repair_questions,
)
from services.llm_service import LLMError, LLMService, llm_service
from services.llm_validation import clean_string

logger = logging.getLogger(__name__)

DRAFT_MCQ_COUNT = 6
DRAFT_SHORT_COUNT = 2
MIN_REQUIREMENTS = 5
MAX_REQUIREMENTS = 8
_MAX_REQUIREMENT_CHARS = 160
# A model draft with fewer usable items than this is replaced by the rule-based one.
_MIN_USABLE_REQUIREMENTS = 3
_MIN_USABLE_QUESTIONS = 3
_MAX_DRAFT_QUESTIONS = 12
_DRAFT_MAX_TOKENS = 2500
_OFFLINE_MCQ_COUNT = 4

_BULLET_RE = re.compile(r"^\s*(?:[-*•●▪]+|\d{1,2}[.)])\s+(\S.*)$")
_HEADING_RE = re.compile(r"^[^.!?]{2,60}:?$")
_REQUIREMENT_HEADING_RE = re.compile(
    r"requirement|qualification|must[- ]have|what (?:we|you)(?:'re| are| will)? (?:looking|need|bring)"
    r"|who you are|skills|experience|you have",
    re.IGNORECASE,
)
_ACRONYM_MAX_CHARS = 3
_SKILL_DISPLAY = {
    "go": "Go", "rest api": "REST APIs", "ci/cd": "CI/CD", "javascript": "JavaScript",
    "typescript": "TypeScript", "postgresql": "PostgreSQL", "mysql": "MySQL", "mongodb": "MongoDB",
    "graphql": "GraphQL", "github": "GitHub", "gitlab": "GitLab",
}
# Taxonomy categories that make poor "show us your knowledge of X" questions.
_NON_TECHNICAL_CATEGORIES = ("soft_skills", "certifications")


def display_skill(skill: str) -> str:
    """A taxonomy skill ("sql", "machine learning") as a recruiter would write it."""
    if skill in _SKILL_DISPLAY:
        return _SKILL_DISPLAY[skill]
    if len(skill) <= _ACRONYM_MAX_CHARS:
        return skill.upper()
    return skill[0].upper() + skill[1:]


def technical_skills(text: str) -> list[str]:
    """Taxonomy skills mentioned in ``text``, without soft skills and certificates."""
    extractor = get_skill_extractor()
    excluded = {
        skill for category in _NON_TECHNICAL_CATEGORIES for skill in extractor.taxonomy.get(category, [])
    }
    return [skill for skill in extractor.extract(text) if skill not in excluded]


def _shorten(line: str) -> str:
    """One tidy requirement line, cut at a word boundary when too long."""
    line = " ".join(line.split()).rstrip(" .;,")
    if len(line) <= _MAX_REQUIREMENT_CHARS:
        return line
    return line[:_MAX_REQUIREMENT_CHARS].rsplit(" ", 1)[0].rstrip(" ,;:")


def clean_requirements(raw: object, limit: int = MAX_REQUIREMENTS) -> list[str]:
    """Requirement lines as short, single-line, de-duplicated strings."""
    if not isinstance(raw, list):
        return []
    lines: dict[str, str] = {}
    for item in raw:
        line = _shorten(clean_string(item, 1000, single_line=True))
        if line:
            lines.setdefault(line.lower(), line)
    return list(lines.values())[:limit]


def _requirement_bullets(description: str) -> tuple[list[str], list[str]]:
    """Bullet lines of the description: (under a requirements heading, all)."""
    under_heading: list[str] = []
    every: list[str] = []
    in_requirements = False
    for line in description.replace("\r", "\n").split("\n"):
        bullet = _BULLET_RE.match(line)
        if bullet:
            every.append(bullet.group(1))
            if in_requirements:
                under_heading.append(bullet.group(1))
        elif line.strip() and _HEADING_RE.match(line.strip()):
            in_requirements = bool(_REQUIREMENT_HEADING_RE.search(line))
    return under_heading, every


def rule_based_requirements(title: str, description: str) -> list[str]:
    """Requirements without a model: the description's own lines, then skills."""
    under_heading, every = _requirement_bullets(description)
    source = next(
        (lines for lines in (under_heading, every) if len(lines) >= _MIN_USABLE_REQUIREMENTS),
        split_requirements(description),
    )
    requirements = clean_requirements(source)
    if len(requirements) < MIN_REQUIREMENTS:
        mentioned = " ".join(requirements).lower()
        for skill in technical_skills(f"{title}\n{description}"):
            if len(requirements) >= MIN_REQUIREMENTS:
                break
            if skill not in mentioned:
                requirements.append(f"Working knowledge of {display_skill(skill)}")
    return requirements or [f"Relevant experience for the {title} role"]


def rule_based_assessment(title: str, description: str) -> dict:
    """A short assessment from the question bank, matched to detected skills."""
    skills = technical_skills(f"{title}\n{description}")
    entries = [(skill, question_bank.SKILL_QUESTIONS[skill]) for skill in skills
               if skill in question_bank.SKILL_QUESTIONS][:_OFFLINE_MCQ_COUNT]
    general = iter(question_bank.GENERAL_QUESTIONS)
    while len(entries) < _OFFLINE_MCQ_COUNT:
        entries.append(("", next(general)))
    questions: list[dict] = [
        {
            "type": QUESTION_MCQ, "prompt": prompt, "options": list(options),
            "answer_index": answer_index,
            "skill": display_skill(skill) if skill else "Professional practice",
            "points": DEFAULT_POINTS[QUESTION_MCQ],
        }
        for skill, (prompt, options, answer_index) in entries
    ]
    for skill in skills[:DRAFT_SHORT_COUNT]:
        name = display_skill(skill)
        questions.append({
            "type": QUESTION_SHORT,
            "prompt": question_bank.SKILL_SHORT_PROMPT.format(skill=name),
            "guidance": question_bank.SKILL_SHORT_GUIDANCE.format(skill=name),
            "skill": name,
            "points": DEFAULT_POINTS[QUESTION_SHORT],
        })
    for prompt, guidance in question_bank.GENERAL_SHORT_QUESTIONS:
        if len(questions) >= _OFFLINE_MCQ_COUNT + DRAFT_SHORT_COUNT:
            break
        questions.append({
            "type": QUESTION_SHORT, "prompt": prompt.format(title=title), "guidance": guidance,
            "skill": "Communication", "points": DEFAULT_POINTS[QUESTION_SHORT],
        })
    return {
        "time_limit_minutes": DEFAULT_TIME_LIMIT_MINUTES,
        "questions": repair_questions(questions),   # assigns q1..qn
    }


class JobDraftService:
    def __init__(self, llm: LLMService):
        self.llm = llm

    def draft(self, title: str, description: str) -> dict:
        """Return ``{"requirements": [...], "assessment": {...}}``. Never raises
        for an unreachable or misbehaving model."""
        suggestion = self._ask_model(title, description)
        requirements = clean_requirements(suggestion.get("requirements"))
        if len(requirements) < _MIN_USABLE_REQUIREMENTS:
            requirements = rule_based_requirements(title, description)
        questions = repair_questions(suggestion.get("questions"), limit=_MAX_DRAFT_QUESTIONS)
        if len(questions) >= _MIN_USABLE_QUESTIONS:
            assessment = {"time_limit_minutes": DEFAULT_TIME_LIMIT_MINUTES, "questions": questions}
        else:
            assessment = rule_based_assessment(title, description)
        return {"requirements": requirements, "assessment": assessment}

    def _ask_model(self, title: str, description: str) -> dict:
        try:
            return self.llm.generate_json(
                prompts.job_draft_prompt(title, description, DRAFT_MCQ_COUNT, DRAFT_SHORT_COUNT),
                system=prompts.HIRING_MANAGER_SYSTEM,
                max_tokens=_DRAFT_MAX_TOKENS,
            )
        except LLMError as error:
            logger.warning("Job draft model unavailable, using the rule-based draft: %s", error)
            return {}


job_draft_service = JobDraftService(llm_service)
