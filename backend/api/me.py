"""Candidate account routes (``/api/me/...``, role ``candidate``).

Only the candidate's own data, and only through the candidate-facing views:
no scores, ratings, feedback, recruiter notes or AI summaries.
"""
from __future__ import annotations

from flask import Blueprint, jsonify

from api.jobboard import RESUME_MATCH_LIMIT, match_target, resume_match_view
from api.serializers import my_application_view, profile_view, saved_job_view
from api.validation import (
    choice_field,
    json_body,
    line_field,
    string_field,
    uploaded_filename,
    uploaded_resume,
)
from config import Config
from db.documents import SAVED_JOB_KINDS
from errors import Conflict, ValidationError
from jobboard.providers.base import http_url
from security.auth import current_user, require_candidate
from security.rate_limit import rate_limit
from services import candidate_service

me_bp = Blueprint("me", __name__, url_prefix="/api/me")

# Profile fields that may be cleared (sent empty or null), with their limits.
_OPTIONAL_PROFILE_FIELDS = {
    "phone": ("Phone", Config.MAX_PHONE_CHARS),
    "headline": ("Headline", Config.MAX_SHORT_FIELD_CHARS),
    "location": ("Location", Config.MAX_SHORT_FIELD_CHARS),
}
_MAX_REF_CHARS = 200


def _me() -> str:
    return current_user()["id"]


@me_bp.route("/profile", methods=["GET"])
@require_candidate
def get_profile():
    return jsonify({"profile": profile_view(candidate_service.profile(_me()))})


@me_bp.route("/profile", methods=["PATCH"])
@require_candidate
def update_profile():
    """Body: ``{name?, phone?, headline?, location?}``; empty or null clears an optional field."""
    data = json_body()
    fields: dict[str, str | None] = {}
    if "name" in data:
        fields["name"] = line_field(data, "name", max_chars=Config.MAX_NAME_CHARS, label="Name")
    for name, (label, limit) in _OPTIONAL_PROFILE_FIELDS.items():
        if name in data:
            fields[name] = line_field(data, name, max_chars=limit, required=False, label=label) or None
    return jsonify({"profile": profile_view(candidate_service.update_profile(_me(), fields))})


@me_bp.route("/resume", methods=["PUT"])
@require_candidate
def put_resume():
    """Multipart ``resume``: store its text and recompute the quality report."""
    parsed = uploaded_resume()
    return jsonify({"profile": profile_view(candidate_service.save_resume(_me(), parsed, uploaded_filename()))})


@me_bp.route("/resume", methods=["DELETE"])
@require_candidate
def delete_resume():
    return jsonify({"profile": profile_view(candidate_service.delete_resume(_me()))})


@me_bp.route("/applications", methods=["GET"])
@require_candidate
def list_applications():
    return jsonify({"applications": [
        my_application_view(application, job, company)
        for application, job, company in candidate_service.my_applications(_me())
    ]})


@me_bp.route("/saved-jobs", methods=["GET"])
@require_candidate
def list_saved_jobs():
    return jsonify({"saved": [saved_job_view(saved) for saved in candidate_service.list_saved_jobs(_me())]})


@me_bp.route("/saved-jobs", methods=["POST"])
@require_candidate
def save_job():
    """Body: ``{kind, ref, title, company, location?, url?}``. Saving twice returns the first."""
    data = json_body()
    kind = choice_field(data, "kind", SAVED_JOB_KINDS)
    ref = string_field(data, "ref", max_chars=_MAX_REF_CHARS, label="ref")
    url = string_field(data, "url", max_chars=Config.MAX_URL_CHARS, required=False, label="URL") or None
    if url is not None and http_url(url) is None:
        raise ValidationError("URL must be an http(s) address")
    fields = {
        "title": line_field(data, "title", max_chars=Config.MAX_TITLE_CHARS, label="Title"),
        "company": line_field(
            data, "company", max_chars=Config.MAX_SHORT_FIELD_CHARS, required=False, label="Company"
        ),
        "location": line_field(
            data, "location", max_chars=Config.MAX_SHORT_FIELD_CHARS, required=False, label="Location"
        ) or None,
        "url": url,
    }
    saved, created = candidate_service.save_job(_me(), kind, ref, fields)
    return jsonify({"saved": saved_job_view(saved)}), 201 if created else 200


@me_bp.route("/saved-jobs/<saved_id>", methods=["DELETE"])
@require_candidate
def delete_saved_job(saved_id: str):
    candidate_service.delete_saved_job(_me(), saved_id)
    return jsonify({"ok": True})


@me_bp.route("/resume-match", methods=["POST"])
@require_candidate
@rate_limit(*RESUME_MATCH_LIMIT)
def resume_match():
    """Body: ``{live_job_id | job_slug | description}`` -> ``ResumeMatch`` for the saved resume."""
    target = match_target(json_body())
    parsed = candidate_service.saved_resume(_me())
    if parsed is None:
        raise Conflict("Save a resume on your profile first", code="no_resume")
    return jsonify(resume_match_view(parsed, target))
