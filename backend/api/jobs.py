"""Recruiter routes for jobs: CRUD, the AI draft, and the overview."""
from __future__ import annotations

from flask import Blueprint, jsonify
from sqlalchemy import select

from api.serializers import application_summary, job_view
from api.validation import json_body, line_field, single_line, string_field
from config import Config
from db import Application, Job, session_scope
from db.models import JOB_STATUSES
from errors import ValidationError
from security.auth import current_user, require_auth
from services import job_service
from services.assessment_schema import validate_assessment
from services.job_draft_service import job_draft_service

jobs_bp = Blueprint("jobs", __name__, url_prefix="/api")

_MAX_REQUIREMENTS = 20
_MAX_REQUIREMENT_CHARS = 300
_RECENT_APPLICATIONS = 8


def _requirements(value: object) -> list[str]:
    if not isinstance(value, list) or not all(isinstance(item, str) for item in value):
        raise ValidationError("requirements must be a list of strings")
    lines = [single_line(item) for item in value]
    lines = [line for line in lines if line]
    if len(lines) > _MAX_REQUIREMENTS:
        raise ValidationError(f"A job can have at most {_MAX_REQUIREMENTS} requirements")
    if any(len(line) > _MAX_REQUIREMENT_CHARS for line in lines):
        raise ValidationError(f"A requirement can be at most {_MAX_REQUIREMENT_CHARS} characters")
    return lines


def _question_count(value: object) -> int:
    count = value.get("question_count") if isinstance(value, dict) else None
    if not isinstance(count, int) or isinstance(count, bool) or not 1 <= count <= Config.MAX_INTERVIEW_QUESTIONS:
        raise ValidationError(
            f"interview.question_count must be a whole number from 1 to {Config.MAX_INTERVIEW_QUESTIONS}"
        )
    return count


def _job_fields(data: dict, *, partial: bool) -> dict[str, object]:
    """Validated model fields from a job payload.

    With ``partial`` (PATCH) only the fields present are returned; otherwise
    title and description are required. Read-only fields a client echoes back
    (id, slug, stats, ...) are ignored.
    """
    fields: dict[str, object] = {}
    if "title" in data or not partial:
        fields["title"] = line_field(data, "title", max_chars=Config.MAX_TITLE_CHARS, label="Title")
    if "description" in data or not partial:
        fields["description"] = string_field(
            data, "description", max_chars=Config.MAX_JOB_DESCRIPTION_CHARS, label="Description"
        )
    for name, label in (("location", "Location"), ("employment_type", "Employment type")):
        if name in data:
            fields[name] = line_field(
                data, name, max_chars=Config.MAX_SHORT_FIELD_CHARS, required=False, label=label
            )
    if "requirements" in data:
        fields["requirements"] = _requirements(data["requirements"])
    if "assessment" in data:
        fields["assessment"] = validate_assessment(data["assessment"])
    if "interview" in data:
        fields["interview_question_count"] = _question_count(data["interview"])
    if "status" in data:
        if data["status"] not in JOB_STATUSES:
            raise ValidationError("status must be one of: " + ", ".join(JOB_STATUSES))
        fields["status"] = data["status"]
    return fields


def _view(session, job: Job) -> dict:
    return job_view(job, job_service.stage_counts(session, [job.id])[job.id])


def _job_views(session, user_id: str) -> list[dict]:
    jobs = session.scalars(
        select(Job).where(Job.user_id == user_id).order_by(Job.created_at.desc())
    ).all()
    counts = job_service.stage_counts(session, [job.id for job in jobs])
    return [job_view(job, counts[job.id]) for job in jobs]


@jobs_bp.route("/overview", methods=["GET"])
@require_auth
def overview():
    """Dashboard numbers, the latest applications and every job.

    ``awaiting_review`` counts candidates who finished the interview and are
    waiting for the recruiter's decision (stage ``interviewed``).
    """
    user_id = current_user().id
    with session_scope() as session:
        jobs = _job_views(session, user_id)
        recent = session.execute(
            select(Application, Job.title)
            .join(Job, Job.id == Application.job_id)
            .where(Job.user_id == user_id)
            .order_by(Application.created_at.desc())
            .limit(_RECENT_APPLICATIONS)
        ).all()
        recent_applications = [application_summary(application, title) for application, title in recent]
    return jsonify({
        "stats": {
            "open_jobs": sum(job["status"] == "open" for job in jobs),
            "candidates": sum(job["stats"]["total"] for job in jobs),
            "awaiting_review": sum(job["stats"]["interviewed"] for job in jobs),
            "shortlisted": sum(job["stats"]["shortlisted"] for job in jobs),
        },
        "recent_applications": recent_applications,
        "jobs": jobs,
    })


@jobs_bp.route("/jobs", methods=["GET"])
@require_auth
def list_jobs():
    with session_scope() as session:
        return jsonify({"jobs": _job_views(session, current_user().id)})


@jobs_bp.route("/jobs/draft", methods=["POST"])
@require_auth
def draft_job():
    """Body: ``{title, description}`` -> ``{requirements, assessment}``. Nothing is saved."""
    fields = _job_fields(json_body(), partial=False)
    return jsonify(job_draft_service.draft(fields["title"], fields["description"]))


@jobs_bp.route("/jobs", methods=["POST"])
@require_auth
def create_job():
    """Create a job. Requirements and assessment are drafted when not supplied.

    ``"assessment": null`` (or an assessment without questions) is a choice,
    not an omission: the job then has no assessment step.
    """
    fields = _job_fields(json_body(), partial=False)
    if "requirements" not in fields or "assessment" not in fields:
        draft = job_draft_service.draft(fields["title"], fields["description"])
        fields.setdefault("requirements", draft["requirements"])
        fields.setdefault("assessment", draft["assessment"])
    fields.setdefault("interview_question_count", Config.DEFAULT_INTERVIEW_QUESTIONS)
    with session_scope() as session:
        job = Job(user_id=current_user().id, slug=job_service.new_slug(session, fields["title"]), **fields)
        session.add(job)
        session.flush()
        return jsonify({"job": _view(session, job)}), 201


@jobs_bp.route("/jobs/<job_id>", methods=["GET"])
@require_auth
def get_job(job_id: str):
    with session_scope() as session:
        return jsonify({"job": _view(session, job_service.owned_job(session, current_user().id, job_id))})


@jobs_bp.route("/jobs/<job_id>", methods=["PATCH"])
@require_auth
def update_job(job_id: str):
    """Change any editable job field. The slug (public link) never changes."""
    fields = _job_fields(json_body(), partial=True)
    with session_scope() as session:
        job = job_service.owned_job(session, current_user().id, job_id)
        for name, value in fields.items():
            setattr(job, name, value)
        session.flush()
        return jsonify({"job": _view(session, job)})


@jobs_bp.route("/jobs/<job_id>", methods=["DELETE"])
@require_auth
def delete_job(job_id: str):
    """Delete a job and, through the foreign key cascade, its applications."""
    with session_scope() as session:
        session.delete(job_service.owned_job(session, current_user().id, job_id))
    return jsonify({"ok": True})
