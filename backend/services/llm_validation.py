"""Validation of JSON returned by the LLM.

Model output is untrusted: it can be malformed, out of range, or steered by
text hidden in a resume. Every field is therefore coerced to the exact type and
range the API promises, or dropped (``None`` / empty) when it cannot be. A
missing value stays missing; nothing here invents a default score.
"""
from __future__ import annotations

import math
import re

_MAX_NOTES_CHARS = 1500
_MAX_FEEDBACK_CHARS = 1200
_MAX_GRADE_FEEDBACK_CHARS = 300
_MAX_SKILLS = 25
_MAX_SKILL_CHARS = 40
_CONTROL_RE = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")
_NUMBER_RE = re.compile(r"^\s*(-?\d+(?:\.\d+)?)\s*(?:%|/\s*\d+)?\s*$")


def _to_number(value: object) -> float | None:
    """Read a number from an int, float or strings like "85", "85%", "8/10"."""
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value) if math.isfinite(value) else None
    if isinstance(value, str):
        match = _NUMBER_RE.match(value)
        return float(match.group(1)) if match else None
    return None


def clamp_int(value: object, low: int, high: int) -> int | None:
    """``value`` as an integer within ``[low, high]``, or ``None`` if not numeric."""
    number = _to_number(value)
    if number is None:
        return None
    return int(min(high, max(low, round(number))))


def clean_string(value: object, max_chars: int, single_line: bool = False) -> str:
    """A trimmed, length-limited string; non-strings become "".

    Control characters are removed. Line breaks are kept (feedback may contain
    bullet points) unless ``single_line`` is set.
    """
    if not isinstance(value, str):
        return ""
    text = _CONTROL_RE.sub("", value)
    if single_line:
        text = " ".join(text.split())
    return text.strip()[:max_chars].strip()


def clean_skills(value: object) -> list[str]:
    """A de-duplicated list of short skill names; anything else is dropped."""
    if not isinstance(value, list):
        return []
    skills: dict[str, str] = {}
    for item in value:
        skill = clean_string(item, _MAX_SKILL_CHARS + 1, single_line=True)
        if skill and len(skill) <= _MAX_SKILL_CHARS:
            skills.setdefault(skill.lower(), skill)
    return list(skills.values())[:_MAX_SKILLS]


def validate_resume_review(data: dict) -> dict:
    """Normalise ``{"score", "notes", "skills"}`` from a resume review."""
    return {
        "score": clamp_int(data.get("score"), 0, 100),
        "notes": clean_string(data.get("notes"), _MAX_NOTES_CHARS),
        "skills": clean_skills(data.get("skills")),
    }


def validate_short_answer_grade(data: dict, points: int) -> dict | None:
    """Normalise ``{"earned", "feedback"}`` for an answer worth ``points``.

    ``None`` when the model gave no usable number: the answer then stays
    ungraded rather than receiving an invented mark.
    """
    earned = clamp_int(data.get("earned"), 0, points)
    if earned is None:
        return None
    return {
        "earned": earned,
        "feedback": clean_string(data.get("feedback"), _MAX_GRADE_FEEDBACK_CHARS, single_line=True),
    }


def validate_answer_evaluation(data: dict) -> dict:
    """Normalise ``{"rating", "feedback"}`` from an answer evaluation."""
    return {
        "rating": clamp_int(data.get("rating"), 1, 10),
        "feedback": clean_string(data.get("feedback"), _MAX_FEEDBACK_CHARS),
    }
