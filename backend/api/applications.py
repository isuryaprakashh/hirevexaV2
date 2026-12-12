"""Recruiter routes for applications: the pipeline, the scorecard, Ask AI."""
from __future__ import annotations

from flask import Blueprint, jsonify, request
from sqlalchemy import select

from api.serializers import application_detail, application_summary
from api.validation import email_field, json_body, line_field, string_field, uploaded_resume
from config import Config
from db import Application, session_scope
from db.models import STAGES
from errors import ValidationError
from security.auth import current_user, require_auth
from services import application_service, job_service
from services.chat_service import chat_service

applications_bp = Blueprint("applications", __name__, url_prefix="/api")

_DEFAULT_NAME = "Candidate"


def _stage(value: object) -> str:
    if value not in STAGES:
        raise ValidationError("stage must be one of: " + ", ".join(STAGES))
    return value


@applications_bp.route("/jobs/<job_id>/applications", methods=["GET"])
@require_auth
def list_applications(job_id: str):
    """A job's applications, newest first. ``?stage=`` filters the pipeline."""
    stage = request.args.get("stage", "").strip()
    with session_scope() as session:
        job = job_service.owned_job(session, current_user().id, job_id)
        query = select(Application).where(Application.job_id == job.id)
        if stage:
            query = query.where(Application.stage == _stage(stage))
        applications = session.scalars(query.order_by(Application.created_at.desc())).all()
        return jsonify({
            "applications": [application_summary(application, job.title) for application in applications]
        })


@applications_bp.route("/jobs/<job_id>/applications", methods=["POST"])
@require_auth
def add_application(job_id: str):
    """The recruiter adds a candidate by hand (multipart: ``resume``, ``name?``, ``email?``).

    Name and email default to what the resume parser found. No email is sent:
    the recruiter decides whether to pass the candidate link on.
    """
    parsed = uploaded_resume()
    name = line_field(
        request.form, "name", max_chars=Config.MAX_NAME_CHARS, required=False, label="Name"
    ) or parsed.name[:Config.MAX_NAME_CHARS] or _DEFAULT_NAME
    email = email_field(request.form, required=False) or parsed.email.lower()[:Config.MAX_EMAIL_CHARS]
    with session_scope() as session:
        job = job_service.owned_job(session, current_user().id, job_id)
        application = application_service.create(session, job, parsed, name, email, parsed.phone)
        summary = application_summary(application, job.title)
    application_service.schedule_analysis(application.id)
    return jsonify({"application": summary}), 201


@applications_bp.route("/applications/<application_id>", methods=["GET"])
@require_auth
def get_application(application_id: str):
    with session_scope() as session:
        application = job_service.owned_application(session, current_user().id, application_id)
        return jsonify({"application": application_detail(application, application.job.title)})


@applications_bp.route("/applications/<application_id>", methods=["PATCH"])
@require_auth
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
    with session_scope() as session:
        application = job_service.owned_application(session, current_user().id, application_id)
        for name, value in changes.items():
            setattr(application, name, value)
        session.flush()
        return jsonify({"application": application_detail(application, application.job.title)})


@applications_bp.route("/applications/<application_id>", methods=["DELETE"])
@require_auth
def delete_application(application_id: str):
    with session_scope() as session:
        session.delete(job_service.owned_application(session, current_user().id, application_id))
    return jsonify({"ok": True})


@applications_bp.route("/applications/<application_id>/ask", methods=["POST"])
@require_auth
def ask(application_id: str):
    """Body: ``{message}`` -> ``{reply, sources}``, answered from the stored resume.

    Answers with 503 ``ai_unavailable`` when no language model is reachable.
    """
    message = string_field(json_body(), "message", max_chars=Config.MAX_MESSAGE_CHARS, label="Message")
    with session_scope() as session:
        resume_text = job_service.owned_application(session, current_user().id, application_id).resume_text
    answer = chat_service.answer(message, resume_text)
    return jsonify({"reply": answer["reply"], "sources": answer["sources"]})
