"""Jobs: slugs, per-stage statistics and ownership-checked lookups."""
from __future__ import annotations

import re
import secrets
import string
import unicodedata

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from db import Application, Job
from db.models import STAGES
from errors import NotFound

_SLUG_MAX_CHARS = 60
_SLUG_SUFFIX_CHARS = 4
_SLUG_ALPHABET = string.ascii_lowercase + string.digits
_NON_SLUG_RE = re.compile(r"[^a-z0-9]+")


def slugify(title: str) -> str:
    """"Senior Full-Stack Engineer" -> "senior-full-stack-engineer"."""
    ascii_title = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode("ascii")
    return _NON_SLUG_RE.sub("-", ascii_title.lower()).strip("-")[:_SLUG_MAX_CHARS].strip("-") or "job"


def new_slug(session: Session, title: str) -> str:
    """Title slug plus a short random suffix, unique among jobs.

    The suffix keeps two jobs with the same title apart and makes the public
    link hard to guess from the title alone.
    """
    base = slugify(title)
    while True:
        suffix = "".join(secrets.choice(_SLUG_ALPHABET) for _ in range(_SLUG_SUFFIX_CHARS))
        slug = f"{base}-{suffix}"
        if session.scalar(select(Job.id).where(Job.slug == slug)) is None:
            return slug


def owned_job(session: Session, user_id: str, job_id: str) -> Job:
    """The job if it belongs to ``user_id``; otherwise 404 (never 403, so the
    existence of other recruiters' jobs is not revealed)."""
    job = session.scalars(select(Job).where(Job.id == job_id, Job.user_id == user_id)).first()
    if job is None:
        raise NotFound("Job not found")
    return job


def owned_application(session: Session, user_id: str, application_id: str) -> Application:
    """The application if its job belongs to ``user_id``; otherwise 404."""
    application = session.scalars(
        select(Application)
        .join(Job, Job.id == Application.job_id)
        .where(Application.id == application_id, Job.user_id == user_id)
    ).first()
    if application is None:
        raise NotFound("Application not found")
    return application


def stage_counts(session: Session, job_ids: list[str]) -> dict[str, dict[str, int]]:
    """``{job_id: {"total", "applied", ..., "hired"}}`` in one grouped query."""
    counts = {job_id: {"total": 0, **dict.fromkeys(STAGES, 0)} for job_id in job_ids}
    if not job_ids:
        return counts
    rows = session.execute(
        select(Application.job_id, Application.stage, func.count())
        .where(Application.job_id.in_(job_ids))
        .group_by(Application.job_id, Application.stage)
    )
    for job_id, stage, count in rows:
        counts[job_id][stage] = count
        counts[job_id]["total"] += count
    return counts
