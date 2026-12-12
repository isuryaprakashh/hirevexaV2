"""Scores: resume fit against a job, and the candidate's overall score.

Resume fit blends two independent AI signals, either of which can be missing:

* ``semantic_score`` - from the RAG pipeline: how well the resume covers each
  requirement, with the matching excerpt as evidence.
* ``llm_score``      - the model's own judgement; missing when no LLM answers.

``score`` is the 60/40 blend when both exist, the single available signal
otherwise, and ``None`` when neither exists. No default number is ever
substituted for a missing signal. The overall score follows the same rule
across the three steps of the hiring loop.
"""
from __future__ import annotations

import logging
import math
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field

from config import Config
from nlp.skill_extractor import get_skill_extractor
from parsing.resume_parser import ParsedResume
from rag.pipeline import MatchResult, RagPipeline, rag_pipeline
from services import prompts
from services.llm_service import LLMError, LLMService, llm_service
from services.llm_validation import validate_resume_review

logger = logging.getLogger(__name__)

_REVIEW_MAX_TOKENS = 600
# Weights of the overall score (docs/API.md): they apply to the parts that exist.
OVERALL_WEIGHTS = {"resume": 40, "assessment": 30, "interview": 30}


def round_half_up(value: float) -> int:
    """Round the way people expect (86.5 -> 87); ``round()`` rounds half to even."""
    return math.floor(value + 0.5)


def blend_scores(semantic: int | None, llm: int | None) -> int | None:
    """Combine the two resume signals; ``None`` when neither exists."""
    if semantic is not None and llm is not None:
        return round_half_up(semantic * Config.SEMANTIC_WEIGHT + llm * Config.LLM_WEIGHT)
    return semantic if semantic is not None else llm


def overall_score(resume: int | None, assessment: int | None, interview: int | None) -> int | None:
    """Weighted mean of the part scores that exist, rounded; ``None`` if none do."""
    parts = {"resume": resume, "assessment": assessment, "interview": interview}
    present = {name: score for name, score in parts.items() if score is not None}
    if not present:
        return None
    weight = sum(OVERALL_WEIGHTS[name] for name in present)
    return round_half_up(sum(OVERALL_WEIGHTS[name] * score for name, score in present.items()) / weight)


@dataclass(frozen=True)
class ResumeFit:
    """How well one resume fits one job."""

    score: int | None
    semantic_score: int | None
    llm_score: int | None
    semantic_method: str | None          # "embeddings" | "tfidf" | None
    summary: str | None                  # the model's notes; None without an LLM
    matched_skills: list[str] = field(default_factory=list)
    missing_skills: list[str] = field(default_factory=list)
    # [{"requirement", "excerpt", "section", "similarity"}], one per requirement.
    evidence: list[dict[str, object]] = field(default_factory=list)


def job_text(description: str, requirements: list[str] | None = None, title: str = "") -> str:
    """The job as one text block: what the LLM reads and skills are taken from."""
    parts = [f"Job title: {title}"] if title else []
    parts.append(description.strip())
    if requirements:
        parts.append("Requirements:\n" + "\n".join(f"- {line}" for line in requirements))
    return "\n\n".join(part for part in parts if part)


class ScoringService:
    """Runs the resume-fit analysis used by applications and the free fit check."""

    def __init__(self, llm: LLMService, pipeline: RagPipeline):
        self.llm = llm
        self.pipeline = pipeline
        # The embedding work and the LLM review do not depend on each other,
        # so they run side by side; an analysis takes as long as the slower one.
        self._executor = ThreadPoolExecutor(max_workers=4, thread_name_prefix="review")

    def resume_fit(
        self,
        parsed: ParsedResume,
        description: str,
        requirements: list[str] | None = None,
        title: str = "",
    ) -> ResumeFit:
        """Score a parsed resume against a job.

        When the job has a curated ``requirements`` list, the semantic score
        measures coverage of exactly those lines, so the evidence shown to the
        recruiter lines up with the requirements they wrote. Otherwise the
        requirement lines are taken from the description.
        """
        full_text = job_text(description, requirements, title)
        review_future = self._executor.submit(self._review, parsed.text, full_text)
        criteria = "\n".join(requirements) if requirements else description
        match = self._match(parsed, criteria)
        review = review_future.result()

        llm_score = review["score"] if review else None
        matched, missing = get_skill_extractor().compare(parsed.text, full_text)
        return ResumeFit(
            score=blend_scores(match.score, llm_score),
            semantic_score=match.score,
            llm_score=llm_score,
            semantic_method=match.method,
            summary=(review["notes"] if review else "") or None,
            matched_skills=matched,
            missing_skills=missing,
            evidence=[
                {
                    "requirement": item["requirement"],
                    "excerpt": item["evidence"],
                    "section": item["section"],
                    "similarity": item["similarity"],
                }
                for item in match.breakdown
            ],
        )

    def _match(self, parsed: ParsedResume, criteria: str) -> MatchResult:
        if not criteria.strip():
            return MatchResult(score=None, method=None)
        return self.pipeline.score_match(parsed.text, criteria, parsed)

    def _review(self, resume_text: str, job_description: str) -> dict | None:
        """LLM review, validated. ``None`` when no engine gave usable JSON."""
        try:
            raw = self.llm.generate_json(
                prompts.resume_review_prompt(resume_text, job_description),
                system=prompts.ANALYST_SYSTEM,
                max_tokens=_REVIEW_MAX_TOKENS,
            )
        except LLMError as error:
            logger.warning("LLM resume review unavailable: %s", error)
            return None
        return validate_resume_review(raw)


scoring_service = ScoringService(llm_service, rag_pipeline)
