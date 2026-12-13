"""Jobs: slugs, creation and ownership-checked lookups."""
from __future__ import annotations

import re
import secrets
import string
import unicodedata
from typing import Any

from db.documents import Record
from db.repositories import DuplicateError, applications, jobs
from errors import NotFound

_SLUG_MAX_CHARS = 60
_SLUG_SUFFIX_CHARS = 4
_SLUG_ALPHABET = string.ascii_lowercase + string.digits
_NON_SLUG_RE = re.compile(r"[^a-z0-9]+")
# A clash needs the same title and the same random suffix; a handful of
# attempts is plenty and keeps a pathological case from looping forever.
_SLUG_ATTEMPTS = 8


def slugify(title: str) -> str:
    """"Senior Full-Stack Engineer" -> "senior-full-stack-engineer"."""
    ascii_title = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode("ascii")
    return _NON_SLUG_RE.sub("-", ascii_title.lower()).strip("-")[:_SLUG_MAX_CHARS].strip("-") or "job"


def _slug_candidate(title: str) -> str:
    """Title slug plus a short random suffix.

    The suffix keeps two jobs with the same title apart and makes the public
    link hard to guess from the title alone.
    """
    suffix = "".join(secrets.choice(_SLUG_ALPHABET) for _ in range(_SLUG_SUFFIX_CHARS))
    return f"{slugify(title)}-{suffix}"


def create(user_id: str, fields: dict[str, Any]) -> Record:
    """Insert a job with a fresh slug; the unique index settles any clash."""
    for _ in range(_SLUG_ATTEMPTS):
        try:
            return jobs.create(user_id, _slug_candidate(fields["title"]), fields)
        except DuplicateError:
            continue
    raise RuntimeError("Could not allocate a unique job slug")


def owned_job(user_id: str, job_id: str) -> Record:
    """The job if it belongs to ``user_id``; otherwise 404 (never 403, so the
    existence of other recruiters' jobs is not revealed)."""
    job = jobs.get(job_id, owner_id=user_id)
    if job is None:
        raise NotFound("Job not found")
    return job


def owned_application(user_id: str, application_id: str) -> tuple[Record, Record]:
    """``(application, job)`` if the job belongs to ``user_id``; otherwise 404."""
    application = applications.get(application_id)
    job = jobs.get(application["job_id"], owner_id=user_id) if application else None
    if job is None:
        raise NotFound("Application not found")
    return application, job


def open_job(slug: str) -> Record:
    """The job behind a public link. Draft and closed jobs do not exist publicly."""
    job = jobs.by_slug(slug, status="open")
    if job is None:
        raise NotFound("This job is not available")
    return job


def delete(job_id: str) -> None:
    """Delete a job and its applications.

    The job goes first: an application whose job is gone is unreachable
    (every lookup goes through the job), so a crash in between leaves nothing
    visible behind.
    """
    jobs.delete(job_id)
    applications.delete_for_jobs([job_id])
