"""The public job board: Hirevexa jobs, live listings, the free fit check and
the free resume quality check."""
from __future__ import annotations

from collections.abc import Mapping

from flask import Blueprint, jsonify, request

from api.serializers import public_job_card
from api.validation import int_arg, search_arg, uploaded_resume
from config import Config
from db.repositories import jobs, users
from errors import NotFound, ValidationError
from jobboard.board import get_board
from parsing.resume_parser import ParsedResume
from security.rate_limit import rate_limit
from services import job_service, resume_quality
from services.scoring import scoring_service

jobboard_bp = Blueprint("jobboard", __name__, url_prefix="/api/public")

_MAX_HIREVEXA_JOBS = 200
_MAX_PER_PAGE = 50
_MAX_PAGE = 10_000
_TRUE_VALUES = {"1", "true", "yes", "on"}
_MATCH_TARGETS = ("live_job_id", "job_slug", "description")
RESUME_MATCH_LIMIT = ("resume_match", "RATE_LIMIT_RESUME_MATCH_PER_MINUTE")


@jobboard_bp.route("/jobs", methods=["GET"])
def list_hirevexa_jobs():
    """Open jobs posted on Hirevexa, newest first. ``?q=`` searches title,
    company, location and description."""
    found, _ = jobs.search(
        search_arg("q").split(),
        fields=("title", "location", "description"),
        owners_for=lambda term: users.ids_matching(term, "company"),
        status="open",
        limit=_MAX_HIREVEXA_JOBS,
    )
    owners = users.by_ids(job["user_id"] for job in found)
    return jsonify({"jobs": [
        public_job_card(job, owners[job["user_id"]]["company"] if job["user_id"] in owners else "")
        for job in found
    ]})


@jobboard_bp.route("/live-jobs", methods=["GET"])
def list_live_jobs():
    """Listings from the open job boards, from the server-side cache.

    Query: ``q`` (title, company, tags), ``location``, ``remote=true``,
    ``source`` (one id or several separated by commas), ``page``, ``per_page``.
    A provider that is down is reported in ``sources[].ok``; it never fails
    the request.
    """
    return jsonify(get_board().search(
        q=search_arg("q"),
        location=search_arg("location"),
        remote_only=request.args.get("remote", "").strip().lower() in _TRUE_VALUES,
        sources=[source for source in search_arg("source").split(",") if source.strip()],
        page=int_arg("page", 1, low=1, high=_MAX_PAGE),
        per_page=int_arg("per_page", 20, low=1, high=_MAX_PER_PAGE),
    ))


@jobboard_bp.route("/live-jobs/<job_id>", methods=["GET"])
def get_live_job(job_id: str):
    job = get_board().get(job_id)
    if job is None:
        raise NotFound("This listing is no longer available")
    return jsonify({"job": job.to_dict(include_description=True)})


def match_target(data: Mapping[str, object]) -> tuple[str, str, list[str]]:
    """The job a resume is checked against: ``(title, description, requirements)``.

    ``data`` is the form (public route) or the JSON body (candidate route) and
    must name exactly one of ``live_job_id``, ``job_slug``, ``description``.
    """
    given = [name for name in _MATCH_TARGETS if isinstance(data.get(name), str) and data[name].strip()]
    if len(given) != 1:
        raise ValidationError("Send exactly one of: live_job_id, job_slug, description")
    value = data[given[0]].strip()
    if given[0] == "live_job_id":
        job = get_board().get(value)
        if job is None:
            raise NotFound("This listing is no longer available")
        return job.title, job.description, []
    if given[0] == "job_slug":
        job = job_service.open_job(value)
        return job["title"], job["description"], list(job["requirements"])
    if len(value) > Config.MAX_JOB_DESCRIPTION_CHARS:
        raise ValidationError(
            f"Description is too long (max {Config.MAX_JOB_DESCRIPTION_CHARS} characters)"
        )
    return "", value, []


def resume_match_view(parsed: ParsedResume, target: tuple[str, str, list[str]]) -> dict:
    """The ``ResumeMatch`` shape for a resume against a target."""
    title, description, requirements = target
    fit = scoring_service.resume_fit(parsed, description, requirements, title)
    return {
        "score": fit.score,
        "summary": fit.summary,
        "matched_skills": fit.matched_skills,
        "missing_skills": fit.missing_skills,
        "evidence": fit.evidence,
        "semantic_method": fit.semantic_method,
    }


@jobboard_bp.route("/resume-match", methods=["POST"])
@rate_limit(*RESUME_MATCH_LIMIT)
def resume_match():
    """A free resume-fit check (multipart: ``resume`` + one of ``live_job_id``,
    ``job_slug``, ``description``).

    The resume is scored in memory and nothing is written to the database.
    """
    target = match_target(request.form)
    return jsonify(resume_match_view(uploaded_resume(), target))


@jobboard_bp.route("/resume-quality", methods=["POST"])
@rate_limit("resume_quality", "RATE_LIMIT_RESUME_QUALITY_PER_MINUTE")
def resume_quality_check():
    """A free resume quality report (multipart: ``resume``). Nothing is stored."""
    return jsonify(resume_quality.analyze_parsed(uploaded_resume()))
