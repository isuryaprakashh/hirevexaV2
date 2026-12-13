"""The admin console: platform statistics, users and job postings.

Admins see accounts and postings, never candidate material: nothing here
reads resumes, assessment answers, interview transcripts or scores, and the
admin views in ``api/serializers`` are allow-lists.
"""
from __future__ import annotations

from datetime import datetime, time, timedelta, timezone
from typing import Any

from db.documents import ROLE_CANDIDATE, ROLE_RECRUITER, Record, utcnow
from db.repositories import applications, jobs, users
from errors import NotFound

SERIES_DAYS = 30
_RECENT_DAYS = 7
_SIGNUP_ROLES = (ROLE_RECRUITER, ROLE_CANDIDATE)


def stats() -> dict[str, int]:
    return {
        "users": users.count(),
        "recruiters": users.count(ROLE_RECRUITER),
        "candidates": users.count(ROLE_CANDIDATE),
        "jobs": jobs.count(),
        "open_jobs": jobs.count("open"),
        "applications": applications.count(),
        "applications_last_7_days": applications.count(utcnow() - timedelta(days=_RECENT_DAYS)),
    }


def series(today: datetime | None = None) -> dict[str, Any]:
    """The ``AdminSeries`` shape: the last 30 UTC days, oldest first, zero-filled.

    Each series is one grouped aggregation on the server; only the days with
    data come back and the gaps are filled here.
    """
    last_day = (today or utcnow()).astimezone(timezone.utc).date()
    days = [(last_day - timedelta(days=offset)).isoformat() for offset in range(SERIES_DAYS - 1, -1, -1)]
    since = datetime.combine(last_day - timedelta(days=SERIES_DAYS - 1), time.min, tzinfo=timezone.utc)
    signups = users.daily_signups(since, _SIGNUP_ROLES)
    applied = applications.daily_counts(since)
    posted = jobs.daily_counts(since)
    return {
        "days": SERIES_DAYS,
        "signups": [
            {
                "date": day,
                "recruiters": signups.get((day, ROLE_RECRUITER), 0),
                "candidates": signups.get((day, ROLE_CANDIDATE), 0),
            }
            for day in days
        ],
        "applications": [{"date": day, "count": applied.get(day, 0)} for day in days],
        "jobs_posted": [{"date": day, "count": posted.get(day, 0)} for day in days],
        "applications_by_stage": applications.stage_totals(),
    }


UserRow = tuple[Record, int, int]   # (user, jobs_count, applications_count)


def user_page(q: str, role: str | None, page: int, per_page: int) -> tuple[list[UserRow], int]:
    """One page of users with their counts, and the total that match."""
    found, total = users.search(q, role, skip=(page - 1) * per_page, limit=per_page)
    return _with_counts(found), total


def user_row(user_id: str) -> UserRow:
    user = users.get(user_id)
    if user is None:
        raise NotFound("User not found")
    return _with_counts([user])[0]


def _with_counts(found: list[Record]) -> list[UserRow]:
    """Attach ``jobs_count`` and ``applications_count`` with a few grouped queries.

    ``applications_count`` is what the account is involved in: applications
    received on a recruiter's jobs, the linked applications of a candidate.
    """
    recruiter_ids = [user["id"] for user in found if user["role"] == ROLE_RECRUITER]
    candidate_ids = [user["id"] for user in found if user["role"] == ROLE_CANDIDATE]
    jobs_count = jobs.counts_by_owner(recruiter_ids) if recruiter_ids else {}
    received: dict[str, int] = {}
    if recruiter_ids:
        owner_of = jobs.owners_of(recruiter_ids)
        for job_id, count in applications.counts_by("job_id", owner_of).items():
            received[owner_of[job_id]] = received.get(owner_of[job_id], 0) + count
    linked = applications.counts_by("candidate_user_id", candidate_ids) if candidate_ids else {}
    return [
        (user, jobs_count.get(user["id"], 0), received.get(user["id"], 0) + linked.get(user["id"], 0))
        for user in found
    ]


def job_page(q: str, status: str | None, page: int, per_page: int) -> tuple[list[tuple[Record, Record | None, int]], int]:
    """``([(job, owner, applications_count)], total)`` for one page.

    ``q`` matches the title or slug, or the owner's name, email or company.
    """
    found, total = jobs.search(
        q.split(),
        fields=("title", "slug"),
        owners_for=lambda term: users.ids_matching(term, "name", "email", "company"),
        status=status,
        skip=(page - 1) * per_page,
        limit=per_page,
    )
    owners = users.by_ids(job["user_id"] for job in found)
    counts = applications.counts_by("job_id", [job["id"] for job in found]) if found else {}
    return [(job, owners.get(job["user_id"]), counts.get(job["id"], 0)) for job in found], total


def job_row(job_id: str) -> tuple[Record, Record | None, int]:
    job = jobs.get(job_id)
    if job is None:
        raise NotFound("Job not found")
    return job, users.get(job["user_id"]), applications.counts_by("job_id", [job_id]).get(job_id, 0)


def set_job_status(job_id: str, status: str) -> tuple[Record, Record | None, int]:
    """Take a posting down (``closed``) or restore it (``open``)."""
    if jobs.update(job_id, {"status": status}) is None:
        raise NotFound("Job not found")
    return job_row(job_id)
