"""Admin routes (``/api/admin/...``, role ``admin``).

Accounts and postings only. No route here returns resumes, assessment
answers, interview transcripts or scores (see ``services/admin_service``).
"""
from __future__ import annotations

from flask import Blueprint, jsonify

from api.health import engines
from api.serializers import admin_job_view, admin_user_view
from api.validation import bool_field, choice_arg, choice_field, int_arg, json_body, search_arg
from db.documents import JOB_STATUSES, ROLES
from jobboard.board import get_board
from security.auth import current_user, require_admin
from services import account_service, admin_service
from services.llm_service import llm_service

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")

_DEFAULT_PER_PAGE = 25
_MAX_PER_PAGE = 100
_MAX_PAGE = 10_000
# An admin takes a posting down or restores it; drafts are the recruiter's business.
_ADMIN_JOB_STATUSES = ("closed", "open")


def _page() -> tuple[int, int]:
    return (
        int_arg("page", 1, low=1, high=_MAX_PAGE),
        int_arg("per_page", _DEFAULT_PER_PAGE, low=1, high=_MAX_PER_PAGE),
    )


@admin_bp.route("/overview", methods=["GET"])
@require_admin
def overview():
    llm, embeddings = engines()
    return jsonify({
        "stats": admin_service.stats(),
        "live_jobs": get_board().summary(),
        "llm": {**llm, "reachable": llm_service.reachable()},
        "embeddings": embeddings,
        "series": admin_service.series(),
    })


@admin_bp.route("/users", methods=["GET"])
@require_admin
def list_users():
    """``?q=&role=&page=1&per_page=25``; ``q`` matches name, email or company."""
    page, per_page = _page()
    rows, total = admin_service.user_page(search_arg("q"), choice_arg("role", ROLES), page, per_page)
    return jsonify({
        "users": [admin_user_view(*row) for row in rows],
        "total": total, "page": page, "per_page": per_page,
    })


@admin_bp.route("/users/<user_id>", methods=["PATCH"])
@require_admin
def update_user(user_id: str):
    """Body: ``{disabled}``. Disabling signs the account out everywhere."""
    disabled = bool_field(json_body(), "disabled")
    account_service.set_disabled(current_user(), user_id, disabled)
    return jsonify({"user": admin_user_view(*admin_service.user_row(user_id))})


@admin_bp.route("/jobs", methods=["GET"])
@require_admin
def list_jobs():
    """``?q=&status=&page=1&per_page=25``; ``q`` matches title, slug or the owner."""
    page, per_page = _page()
    rows, total = admin_service.job_page(search_arg("q"), choice_arg("status", JOB_STATUSES), page, per_page)
    return jsonify({
        "jobs": [admin_job_view(*row) for row in rows],
        "total": total, "page": page, "per_page": per_page,
    })


@admin_bp.route("/jobs/<job_id>", methods=["PATCH"])
@require_admin
def update_job(job_id: str):
    """Body: ``{status: "closed" | "open"}``: take a posting down or restore it."""
    status = choice_field(json_body(), "status", _ADMIN_JOB_STATUSES)
    return jsonify({"job": admin_job_view(*admin_service.set_job_status(job_id, status))})
