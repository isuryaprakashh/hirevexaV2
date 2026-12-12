"""The shape of an assessment, enforced in one place.

An assessment is ``{"time_limit_minutes", "questions": [...]}`` where each
question is either

* ``mcq``   - ``prompt``, exactly four ``options``, ``answer_index`` (0-3), or
* ``short`` - ``prompt`` and ``guidance`` (what a good answer covers),

plus ``id`` (``q1``..``qn``, always renumbered here), ``skill`` and ``points``.

The same rules serve two callers with different manners:

* ``validate_assessment`` is for recruiter input: the first problem is
  reported as a ``ValidationError`` that names the question.
* ``repair_assessment`` is for model output: anything unusable is dropped or
  coerced, and whatever valid questions remain are kept.
"""
from __future__ import annotations

from errors import ValidationError
from services.llm_validation import clean_string

QUESTION_MCQ = "mcq"
QUESTION_SHORT = "short"
MCQ_OPTION_COUNT = 4
DEFAULT_TIME_LIMIT_MINUTES = 20
DEFAULT_POINTS = {QUESTION_MCQ: 1, QUESTION_SHORT: 3}

MAX_QUESTIONS = 30
MAX_TIME_LIMIT_MINUTES = 180
MAX_POINTS = 20
_MAX_PROMPT_CHARS = 600
_MAX_OPTION_CHARS = 200
_MAX_GUIDANCE_CHARS = 800
_MAX_SKILL_CHARS = 40
_OPTION_LETTERS = "abcd"


class _Invalid(ValueError):
    """Why one question is unusable (message is safe to show a recruiter)."""


def empty_assessment() -> dict:
    """A job without an assessment step."""
    return {"time_limit_minutes": DEFAULT_TIME_LIMIT_MINUTES, "questions": []}


def _answer_index(raw: dict, options: list[str], lenient: bool) -> int:
    value = raw.get("answer_index")
    if isinstance(value, int) and not isinstance(value, bool) and 0 <= value < len(options):
        return value
    if lenient:
        # Models sometimes answer "2", "C", or repeat the option's text.
        if isinstance(value, str) and value.strip().isdigit() and int(value) < len(options):
            return int(value)
        for candidate in (value, raw.get("answer")):
            if not isinstance(candidate, str):
                continue
            text = candidate.strip()
            if len(text) == 1 and text.lower() in _OPTION_LETTERS[:len(options)]:
                return _OPTION_LETTERS.index(text.lower())
            matches = [i for i, option in enumerate(options) if option.lower() == text.lower()]
            if len(matches) == 1:
                return matches[0]
    raise _Invalid(f"answer_index must be a whole number from 0 to {len(options) - 1}")


def _options(raw: dict, lenient: bool) -> list[str]:
    value = raw.get("options")
    if not isinstance(value, list):
        raise _Invalid("options must be a list of 4 answers")
    options = [clean_string(item, _MAX_OPTION_CHARS + 1, single_line=True) for item in value]
    if lenient:
        options = [option[:_MAX_OPTION_CHARS] for option in options]
    if len(options) != MCQ_OPTION_COUNT or not all(options):
        raise _Invalid("a multiple-choice question needs exactly 4 non-empty options")
    if any(len(option) > _MAX_OPTION_CHARS for option in options):
        raise _Invalid(f"options can be at most {_MAX_OPTION_CHARS} characters")
    if len({option.lower() for option in options}) != MCQ_OPTION_COUNT:
        raise _Invalid("the 4 options must be different")
    return options


def _text(raw: dict, key: str, limit: int, lenient: bool, required: bool = False) -> str:
    value = raw.get(key)
    if value is not None and not isinstance(value, str) and not lenient:
        raise _Invalid(f"{key} must be text")
    text = clean_string(value, limit + 1, single_line=key == "skill")
    if len(text) > limit:
        if not lenient:
            raise _Invalid(f"{key} can be at most {limit} characters")
        text = text[:limit].rstrip()
    if required and not text:
        raise _Invalid(f"{key} is required")
    return text


def _points(raw: dict, kind: str, lenient: bool) -> int:
    value = raw.get("points")
    if value is None:
        return DEFAULT_POINTS[kind]
    if isinstance(value, int) and not isinstance(value, bool) and 1 <= value <= MAX_POINTS:
        return value
    if lenient:
        return DEFAULT_POINTS[kind]
    raise _Invalid(f"points must be a whole number from 1 to {MAX_POINTS}")


def _question(raw: object, lenient: bool) -> dict:
    """One normalised question without its id. Raises ``_Invalid``."""
    if not isinstance(raw, dict):
        raise _Invalid("must be an object")
    kind = raw.get("type")
    if kind not in (QUESTION_MCQ, QUESTION_SHORT):
        raise _Invalid('type must be "mcq" or "short"')
    question: dict[str, object] = {
        "type": kind,
        "prompt": _text(raw, "prompt", _MAX_PROMPT_CHARS, lenient, required=True),
    }
    if kind == QUESTION_MCQ:
        options = _options(raw, lenient)
        question["options"] = options
        question["answer_index"] = _answer_index(raw, options, lenient)
    else:
        question["guidance"] = _text(raw, "guidance", _MAX_GUIDANCE_CHARS, lenient)
    question["skill"] = _text(raw, "skill", _MAX_SKILL_CHARS, lenient)
    question["points"] = _points(raw, kind, lenient)
    return question


def _numbered(questions: list[dict]) -> list[dict]:
    """Give the questions ids q1..qn, with ``id`` as the first key."""
    return [{"id": f"q{number}", **question} for number, question in enumerate(questions, start=1)]


def validate_assessment(raw: object) -> dict:
    """Recruiter-supplied assessment -> stored shape. Raises ``ValidationError``.

    ``None`` (or no questions) is allowed and means the job has no assessment.
    """
    if raw is None:
        return empty_assessment()
    if not isinstance(raw, dict):
        raise ValidationError("assessment must be an object")
    raw_questions = raw.get("questions", [])
    if not isinstance(raw_questions, list):
        raise ValidationError("assessment.questions must be a list")
    if len(raw_questions) > MAX_QUESTIONS:
        raise ValidationError(f"An assessment can have at most {MAX_QUESTIONS} questions")
    time_limit = raw.get("time_limit_minutes", DEFAULT_TIME_LIMIT_MINUTES)
    if (
        not isinstance(time_limit, int) or isinstance(time_limit, bool)
        or not 1 <= time_limit <= MAX_TIME_LIMIT_MINUTES
    ):
        raise ValidationError(
            f"assessment.time_limit_minutes must be a whole number from 1 to {MAX_TIME_LIMIT_MINUTES}"
        )
    questions = []
    for number, item in enumerate(raw_questions, start=1):
        try:
            questions.append(_question(item, lenient=False))
        except _Invalid as problem:
            raise ValidationError(f"Assessment question {number}: {problem}") from None
    return {"time_limit_minutes": time_limit, "questions": _numbered(questions)}


def repair_questions(raw: object, limit: int = MAX_QUESTIONS) -> list[dict]:
    """Model-written questions -> the valid ones, renumbered. Never raises."""
    if not isinstance(raw, list):
        return []
    questions: list[dict] = []
    seen_prompts: set[str] = set()
    for item in raw:
        try:
            question = _question(item, lenient=True)
        except _Invalid:
            continue
        key = str(question["prompt"]).lower()
        if key not in seen_prompts:
            seen_prompts.add(key)
            questions.append(question)
    return _numbered(questions[:limit])


def public_questions(assessment: dict) -> list[dict]:
    """The questions as a candidate may see them: no answers, no guidance."""
    visible = []
    for question in assessment.get("questions", []):
        item = {"id": question["id"], "type": question["type"], "prompt": question["prompt"]}
        if question["type"] == QUESTION_MCQ:
            item["options"] = list(question["options"])
        item["points"] = question["points"]
        visible.append(item)
    return visible
