"""Recruiter routes for applications: the pipeline, the scorecard, Ask AI."""
from __future__ import annotations

from flask import Blueprint, jsonify, request

from api.serializers import application_detail, application_summary
from api.validation import email_field, json_body, line_field, string_field, uploaded_resume
from config import Config
from db.documents import STAGES
from db.repositories import applications
from errors import NotFound, ValidationError
from security.auth import current_user, require_recruiter
from services import application_service, job_service
from services.chat_service import chat_service

applications_bp = Blueprint("applications", __name__, url_prefix="/api")

_DEFAULT_NAME = "Candidate"


def _stage(value: object) -> str:
    if value not in STAGES:
        raise ValidationError("stage must be one of: " + ", ".join(STAGES))
    return value


@applications_bp.route("/jobs/<job_id>/applications", methods=["GET"])
@require_recruiter
def list_applications(job_id: str):
    """A job's applications, newest first. ``?stage=`` filters the pipeline."""
    stage = request.args.get("stage", "").strip()
    job = job_service.owned_job(current_user()["id"], job_id)
    rows = applications.list_for_job(job["id"], _stage(stage) if stage else None)
    return jsonify({"applications": [application_summary(row, job["title"]) for row in rows]})


@applications_bp.route("/jobs/<job_id>/applications", methods=["POST"])
@require_recruiter
def add_application(job_id: str):
    """The recruiter adds a candidate by hand (multipart: ``resume``, ``name?``, ``email?``).

    Name and email default to what the resume parser found. No email is sent:
    the recruiter decides whether to pass the candidate link on. The same
    person may be added more than once on purpose (a second resume version).
    """
    job = job_service.owned_job(current_user()["id"], job_id)
    parsed = uploaded_resume()
    name = line_field(
        request.form, "name", max_chars=Config.MAX_NAME_CHARS, required=False, label="Name"
    ) or parsed.name[:Config.MAX_NAME_CHARS] or _DEFAULT_NAME
    email = email_field(request.form, required=False) or parsed.email.lower()[:Config.MAX_EMAIL_CHARS]
    application = application_service.create(job, parsed, name, email, parsed.phone, unique_email=False)
    application_service.schedule_analysis(application["id"])
    return jsonify({"application": application_summary(application, job["title"])}), 201


@applications_bp.route("/applications/<application_id>", methods=["GET"])
@require_recruiter
def get_application(application_id: str):
    application, job = job_service.owned_application(current_user()["id"], application_id)
    return jsonify({"application": application_detail(application, job["title"])})


@applications_bp.route("/applications/<application_id>", methods=["PATCH"])
@require_recruiter
def update_application(application_id: str):
    """Body: ``{stage?, notes?}``. The recruiter may move a candidate to any stage."""
    data = json_body()
    changes: dict[str, str] = {}
    if "stage" in data:
        changes["stage"] = _stage(data["stage"])
    if "notes" in data:
        changes["notes"] = string_field(
            data, "notes", max_chars=Config.MAX_NOTES_CHARS, required=False, label="Notes"
        )
    application, job = job_service.owned_application(current_user()["id"], application_id)
    if changes:
        application = applications.update(application_id, changes)
        if application is None:
            raise NotFound("Application not found")
    return jsonify({"application": application_detail(application, job["title"])})


@applications_bp.route("/applications/<application_id>", methods=["DELETE"])
@require_recruiter
def delete_application(application_id: str):
    application, _ = job_service.owned_application(current_user()["id"], application_id)
    applications.delete(application["id"])
    return jsonify({"ok": True})


@applications_bp.route("/applications/<application_id>/ask", methods=["POST"])
@require_recruiter
def ask(application_id: str):
    """Body: ``{message}`` -> ``{reply, sources}``, answered from the stored resume.

    Answers with 503 ``ai_unavailable`` when no language model is reachable.
    """
    message = string_field(json_body(), "message", max_chars=Config.MAX_MESSAGE_CHARS, label="Message")
    application, _ = job_service.owned_application(current_user()["id"], application_id)
    answer = chat_service.answer(message, application["resume_text"])
    return jsonify({"reply": answer["reply"], "sources": answer["sources"]})
