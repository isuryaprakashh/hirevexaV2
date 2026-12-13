"""Public routes for candidates: view a job, apply, and the private journey.

No login. A candidate is identified only by the unguessable token in their
link. Every response here is built from an allow-list (``journey_view``,
``public_job_view``): no scores, ratings, correct answers or AI notes.

Applying accepts an optional candidate bearer token: the application is then
linked to the account, and the saved resume and profile can stand in for the
upload and the form fields.
"""
from __future__ import annotations

from flask import Blueprint, jsonify, request

from api.serializers import journey_view, public_job_view
from api.validation import email_field, has_upload, json_body, line_field, string_field, uploaded_resume
from config import Config
from db.documents import ROLE_CANDIDATE
from errors import ValidationError
from parsing.resume_parser import ParsedResume
from security.auth import optional_user
from security.rate_limit import rate_limit
from services import application_service, candidate_service, job_service
from services.assessment_service import assessment_service
from services.background import background
from services.interview_service import interview_service

public_bp = Blueprint("public", __name__, url_prefix="/api/public")

_PUBLIC_WRITE = ("public_write", "RATE_LIMIT_PUBLIC_WRITE_PER_MINUTE")


def _journey(token: str):
    application, job = application_service.by_token(token)
    return jsonify(journey_view(application, job, application_service.company_of(job)))


@public_bp.route("/jobs/<slug>", methods=["GET"])
def get_job(slug: str):
    job = job_service.open_job(slug)
    return jsonify({"job": public_job_view(job, application_service.company_of(job))})


def _resume_for(candidate: dict | None) -> ParsedResume:
    """The uploaded resume, else the signed-in candidate's saved one."""
    if has_upload() or candidate is None:
        return uploaded_resume()
    saved = candidate_service.saved_resume(candidate["id"])
    if saved is None:
        raise ValidationError("A resume file is required (no resume is saved on your profile)")
    return saved


@public_bp.route("/jobs/<slug>/apply", methods=["POST"])
@rate_limit(*_PUBLIC_WRITE)
def apply(slug: str):
    """Multipart: ``name``, ``email``, ``phone?``, ``resume`` file -> ``{token}``.

    With a candidate's bearer token, ``name``, ``email`` and ``phone`` default
    to the profile and ``resume`` to the saved resume. Returns as soon as the
    application is stored; the resume analysis runs in the background and the
    candidate gets one confirmation email with their private link (when SMTP
    is configured).
    """
    candidate = optional_user(ROLE_CANDIDATE)
    profile = candidate or {}
    form = request.form
    name = line_field(
        form, "name", max_chars=Config.MAX_NAME_CHARS, required=candidate is None, label="Name"
    ) or profile.get("name", "")
    email = email_field(form, required=candidate is None) or profile.get("email", "")
    phone = line_field(
        form, "phone", max_chars=Config.MAX_PHONE_CHARS, required=False, label="Phone"
    ) or profile.get("phone") or ""
    parsed = _resume_for(candidate)
    job = job_service.open_job(slug)
    application = application_service.create(
        job, parsed, name, email, phone, candidate_user_id=candidate["id"] if candidate else None,
    )
    application_service.schedule_analysis(application["id"])
    background.submit(application_service.send_received_email, application["id"])
    return jsonify({"token": application["token"]}), 201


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
