"""Request validation helpers shared by the blueprints.

All input checks (presence, type, length) happen in the API layer so services
can assume well-formed arguments. Every failure is a ``ValidationError`` with a
message that names the field.
"""
from __future__ import annotations

import re
from collections.abc import Mapping

from flask import request

from config import Config
from errors import ValidationError
from parsing.resume_parser import ParsedResume, is_valid_email, parse_resume
from services import file_service

_CONTROL_RE = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")
_MIN_RESUME_CHARS = 20


def json_body() -> dict:
    """The request body as a JSON object, or a 400 error."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ValidationError("Request body must be a JSON object")
    return data


def string_field(
    data: Mapping[str, object],
    name: str,
    *,
    max_chars: int,
    required: bool = True,
    default: str = "",
    label: str | None = None,
) -> str:
    """Read a string field: must be a string, is trimmed, and is length-limited.

    ``label`` is the human name used in error messages. A missing or empty
    optional field returns ``default``. Works for JSON bodies and form data.
    """
    label = label or name
    value = data.get(name)
    if value is None:
        if required:
            raise ValidationError(f"{label} is required")
        return default
    if not isinstance(value, str):
        raise ValidationError(f"{label} must be a string")
    value = value.strip()
    if not value:
        if required:
            raise ValidationError(f"{label} cannot be empty")
        return default
    if len(value) > max_chars:
        raise ValidationError(f"{label} is too long (max {max_chars} characters)")
    return value


def single_line(value: str) -> str:
    """Collapse to one line without control characters (names, titles)."""
    return " ".join(_CONTROL_RE.sub(" ", value).split())


def line_field(data: Mapping[str, object], name: str, *, max_chars: int, **options) -> str:
    """A ``string_field`` that must fit on one line (names, titles, locations)."""
    return single_line(string_field(data, name, max_chars=max_chars, **options))


def email_field(data: Mapping[str, object], name: str = "email", *, required: bool = True) -> str:
    """A syntactically valid email address, lower-cased ("" when optional and absent)."""
    value = string_field(
        data, name, max_chars=Config.MAX_EMAIL_CHARS, required=required, label="Email"
    ).lower()
    if value and not is_valid_email(value):
        raise ValidationError("Email is not a valid address")
    return value


def int_arg(name: str, default: int, *, low: int, high: int) -> int:
    """An integer query parameter clamped to ``[low, high]``."""
    raw = request.args.get(name)
    if raw is None or raw == "":
        return default
    try:
        return min(high, max(low, int(raw)))
    except ValueError:
        raise ValidationError(f"{name} must be a whole number") from None


def choice_field(data: Mapping[str, object], name: str, choices: tuple[str, ...]) -> str:
    """A field whose value must be one of ``choices``."""
    value = data.get(name)
    if value not in choices:
        raise ValidationError(f"{name} must be one of: " + ", ".join(choices))
    return value


def choice_arg(name: str, choices: tuple[str, ...]) -> str | None:
    """An optional query parameter restricted to ``choices`` (empty means "any")."""
    value = request.args.get(name, "").strip()
    if not value:
        return None
    if value not in choices:
        raise ValidationError(f"{name} must be one of: " + ", ".join(choices))
    return value


def bool_field(data: Mapping[str, object], name: str) -> bool:
    value = data.get(name)
    if not isinstance(value, bool):
        raise ValidationError(f"{name} must be true or false")
    return value


def search_arg(name: str) -> str:
    """A free-text query parameter, whitespace collapsed and length-limited."""
    value = " ".join(request.args.get(name, "").split())
    if len(value) > Config.MAX_SEARCH_CHARS:
        raise ValidationError(f"{name} is too long (max {Config.MAX_SEARCH_CHARS} characters)")
    return value


def has_upload(name: str = "resume") -> bool:
    upload = request.files.get(name)
    return upload is not None and bool(upload.filename)


def uploaded_filename(name: str = "resume") -> str:
    """The upload's file name without any path, for display only."""
    raw = request.files[name].filename or ""
    return single_line(raw.replace("\\", "/").rsplit("/", 1)[-1])[:Config.MAX_FILENAME_CHARS] or "resume"


def uploaded_resume() -> ParsedResume:
    """Validate the uploaded ``resume`` file and return it parsed.

    The upload is read from the request stream straight into text; only the
    candidate's own "save my resume" route keeps that text. (Werkzeug may
    spool a large upload to an anonymous temporary file, which is deleted
    when the request ends.)
    """
    upload = request.files.get("resume")
    if not has_upload():
        raise ValidationError("A resume file is required")
    if not file_service.allowed_file(upload.filename):
        raise ValidationError("Unsupported file type. Use .txt, .pdf, or .docx")
    raw_text = file_service.extract_text(upload.stream, upload.filename)
    parsed = parse_resume(raw_text[:Config.MAX_RESUME_CHARS])
    if len(parsed.text) < _MIN_RESUME_CHARS:
        raise ValidationError(
            "Could not extract sufficient text. If this is a scanned PDF, upload a text-based file."
        )
    return parsed
