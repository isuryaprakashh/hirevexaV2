"""The public job board: Hirevexa jobs, live listings, and the free fit check."""
from __future__ import annotations

from flask import Blueprint, jsonify, request
from sqlalchemy import or_, select

from api.public import open_job
from api.serializers import public_job_card
from api.validation import int_arg, uploaded_resume
from config import Config
from db import Job, User, session_scope
from errors import NotFound, ValidationError
from jobboard.board import get_board
from security.rate_limit import rate_limit
from services.scoring import scoring_service

jobboard_bp = Blueprint("jobboard", __name__, url_prefix="/api/public")

_MAX_HIREVEXA_JOBS = 200
_MAX_PER_PAGE = 50
_MAX_PAGE = 10_000
_TRUE_VALUES = {"1", "true", "yes", "on"}
_MATCH_TARGETS = ("live_job_id", "job_slug", "description")


def _search_arg(name: str) -> str:
    value = " ".join(request.args.get(name, "").split())
    if len(value) > Config.MAX_SEARCH_CHARS:
        raise ValidationError(f"{name} is too long (max {Config.MAX_SEARCH_CHARS} characters)")
    return value


def _like(term: str) -> str:
    """``term`` as a LIKE pattern with its own wildcards escaped."""
    escaped = term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


@jobboard_bp.route("/jobs", methods=["GET"])
def list_hirevexa_jobs():
    """Open jobs posted on Hirevexa, newest first. ``?q=`` searches title,
    company, location and description."""
    q = _search_arg("q")
    query = select(Job, User.company).join(User, User.id == Job.user_id).where(Job.status == "open")
    for term in q.split():
        pattern = _like(term)
        query = query.where(or_(
            Job.title.ilike(pattern, escape="\\"),
            User.company.ilike(pattern, escape="\\"),
            Job.location.ilike(pattern, escape="\\"),
            Job.description.ilike(pattern, escape="\\"),
        ))
    with session_scope() as session:
        rows = session.execute(query.order_by(Job.created_at.desc()).limit(_MAX_HIREVEXA_JOBS)).all()
        return jsonify({"jobs": [public_job_card(job, company) for job, company in rows]})


@jobboard_bp.route("/live-jobs", methods=["GET"])
def list_live_jobs():
    """Listings from the open job boards, from the server-side cache.

    Query: ``q`` (title, company, tags), ``location``, ``remote=true``,
    ``source`` (one id or several separated by commas), ``page``, ``per_page``.
    A provider that is down is reported in ``sources[].ok``; it never fails
    the request.
    """
    return jsonify(get_board().search(
        q=_search_arg("q"),
        location=_search_arg("location"),
        remote_only=request.args.get("remote", "").strip().lower() in _TRUE_VALUES,
        sources=[source for source in _search_arg("source").split(",") if source.strip()],
        page=int_arg("page", 1, low=1, high=_MAX_PAGE),
        per_page=int_arg("per_page", 20, low=1, high=_MAX_PER_PAGE),
    ))


@jobboard_bp.route("/live-jobs/<job_id>", methods=["GET"])
def get_live_job(job_id: str):
    job = get_board().get(job_id)
    if job is None:
        raise NotFound("This listing is no longer available")
    return jsonify({"job": job.to_dict(include_description=True)})


def _match_target() -> tuple[str, str, list[str]]:
    """The job a resume is checked against: ``(title, description, requirements)``."""
    given = [name for name in _MATCH_TARGETS if request.form.get(name, "").strip()]
    if len(given) != 1:
        raise ValidationError("Send exactly one of: live_job_id, job_slug, description")
    value = request.form[given[0]].strip()
    if given[0] == "live_job_id":
        job = get_board().get(value)
        if job is None:
            raise NotFound("This listing is no longer available")
        return job.title, job.description, []
    if given[0] == "job_slug":
        with session_scope() as session:
            job = open_job(session, value)
            return job.title, job.description, list(job.requirements)
    if len(value) > Config.MAX_JOB_DESCRIPTION_CHARS:
        raise ValidationError(
            f"Description is too long (max {Config.MAX_JOB_DESCRIPTION_CHARS} characters)"
        )
    return "", value, []


@jobboard_bp.route("/resume-match", methods=["POST"])
@rate_limit("resume_match", "RATE_LIMIT_RESUME_MATCH_PER_MINUTE")
def resume_match():
    """A free resume-fit check (multipart: ``resume`` + one of ``live_job_id``,
    ``job_slug``, ``description``).

    The resume is scored in memory and nothing is written to the database.
    """
    title, description, requirements = _match_target()
    fit = scoring_service.resume_fit(uploaded_resume(), description, requirements, title)
    return jsonify({
        "score": fit.score,
        "summary": fit.summary,
        "matched_skills": fit.matched_skills,
        "missing_skills": fit.missing_skills,
        "evidence": fit.evidence,
        "semantic_method": fit.semantic_method,
    })
