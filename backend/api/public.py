"""Public routes for candidates: view a job, apply, and the private journey.

No login. A candidate is identified only by the unguessable token in their
link. Every response here is built from an allow-list (``journey_view``,
``public_job_view``): no scores, ratings, correct answers or AI notes.
"""
from __future__ import annotations

from flask import Blueprint, jsonify, request
from sqlalchemy import select

from api.serializers import journey_view, public_job_view
from api.validation import email_field, json_body, line_field, string_field, uploaded_resume
from config import Config
from db import Application, Job, session_scope
from errors import Conflict, NotFound
from security.rate_limit import rate_limit
from services import application_service
from services.assessment_service import assessment_service
from services.background import background
from services.interview_service import interview_service

public_bp = Blueprint("public", __name__, url_prefix="/api/public")

_PUBLIC_WRITE = ("public_write", "RATE_LIMIT_PUBLIC_WRITE_PER_MINUTE")


def open_job(session, slug: str) -> Job:
    """The job behind a public link. Draft and closed jobs do not exist publicly."""
    job = session.scalars(select(Job).where(Job.slug == slug, Job.status == "open")).first()
    if job is None:
        raise NotFound("This job is not available")
    return job


def _journey(token: str):
    with session_scope() as session:
        application = application_service.by_token(session, token)
        job = application.job
        return jsonify(journey_view(application, job, job.owner.company))


@public_bp.route("/jobs/<slug>", methods=["GET"])
def get_job(slug: str):
    with session_scope() as session:
        job = open_job(session, slug)
        return jsonify({"job": public_job_view(job, job.owner.company)})


@public_bp.route("/jobs/<slug>/apply", methods=["POST"])
@rate_limit(*_PUBLIC_WRITE)
def apply(slug: str):
    """Multipart: ``name``, ``email``, ``phone?``, ``resume`` file -> ``{token}``.

    Returns as soon as the application is stored; the resume analysis runs in
    the background and the candidate gets one confirmation email with their
    private link (when SMTP is configured).
    """
    name = line_field(request.form, "name", max_chars=Config.MAX_NAME_CHARS, label="Name")
    email = email_field(request.form)
    phone = line_field(
        request.form, "phone", max_chars=Config.MAX_PHONE_CHARS, required=False, label="Phone"
    )
    parsed = uploaded_resume()
    with session_scope() as session:
        job = open_job(session, slug)
        already_applied = session.scalar(
            select(Application.id).where(Application.job_id == job.id, Application.email == email)
        )
        if already_applied is not None:
            raise Conflict(
                "An application with this email already exists for this job. "
                "Use the link from your confirmation to continue.",
                code="already_applied",
            )
        application = application_service.create(session, job, parsed, name, email, phone)
        application_id, token = application.id, application.token
    application_service.schedule_analysis(application_id)
    background.submit(application_service.send_received_email, application_id)
    return jsonify({"token": token}), 201


@public_bp.route("/applications/<token>", methods=["GET"])
def get_journey(token: str):
    return _journey(token)


@public_bp.route("/applications/<token>/assessment", methods=["GET"])
def get_assessment(token: str):
    """The questions, without answers or guidance. The first call starts the clock."""
    return jsonify(assessment_service.questions_for(token))


@public_bp.route("/applications/<token>/assessment", methods=["POST"])
@rate_limit(*_PUBLIC_WRITE)
def submit_assessment(token: str):
    """Body: ``{answers: [{question_id, response}]}`` -> ``Journey``. Once only."""
    assessment_service.submit(token, json_body().get("answers"))
    return _journey(token)


@public_bp.route("/applications/<token>/interview/start", methods=["POST"])
@rate_limit(*_PUBLIC_WRITE)
def start_interview(token: str):
    interview_service.start(token)
    return _journey(token)


@public_bp.route("/applications/<token>/interview/answer", methods=["POST"])
@rate_limit(*_PUBLIC_WRITE)
def answer_interview(token: str):
    """Body: ``{answer}`` -> ``Journey`` with the next question (or done)."""
    answer = string_field(json_body(), "answer", max_chars=Config.MAX_ANSWER_CHARS, label="Answer")
    interview_service.answer(token, answer)
    return _journey(token)
