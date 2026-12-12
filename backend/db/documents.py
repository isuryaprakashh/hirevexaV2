"""Document shapes, shared constants and the small helpers every layer uses.

MongoDB has no schema, so this module is the schema: the ``TypedDict`` classes
below describe each collection exactly as the repositories read and write it.
Repositories hand documents out as plain dicts with the Mongo ``_id`` renamed
to ``id``; nothing above ``db/`` ever sees ``_id`` or an ``ObjectId``.

IDs are random, prefixed strings (``j_3f9a...``): opaque to clients and not
guessable by counting.
"""
from __future__ import annotations

import secrets
import threading
from datetime import datetime, timedelta, timezone
from typing import Any, TypedDict

Record = dict[str, Any]

ROLE_RECRUITER = "recruiter"
ROLE_CANDIDATE = "candidate"
ROLE_ADMIN = "admin"
ROLES = (ROLE_RECRUITER, ROLE_CANDIDATE, ROLE_ADMIN)

JOB_STATUSES = ("draft", "open", "closed")
STAGES = ("applied", "assessed", "interviewed", "shortlisted", "rejected", "hired")
ANALYSIS_PENDING = "pending"
ANALYSIS_DONE = "done"
ANALYSIS_FAILED = "failed"

SAVED_JOB_KINDS = ("hirevexa", "live")

_ID_BYTES = 8
_MILLISECOND = timedelta(milliseconds=1)
_clock_lock = threading.Lock()
_last_moment = datetime.min.replace(tzinfo=timezone.utc)


class SavedResume(TypedDict):
    """A candidate's saved resume, embedded in their user document."""

    filename: str
    text: str
    updated_at: datetime
    skills: list[str]
    years_experience: float | None
    quality: dict[str, Any]          # the ResumeQuality shape of docs/API.md


class UserDoc(TypedDict):
    id: str                          # u_...
    name: str
    email: str
    email_lower: str                 # unique; what lookups and the index use
    company: str                     # recruiters; "" otherwise
    password_hash: str
    role: str                        # recruiter | candidate | admin
    disabled: bool
    created_at: datetime
    phone: str | None                # candidate profile
    headline: str | None
    location: str | None
    resume: SavedResume | None


class AuthTokenDoc(TypedDict):
    """A login session. Only a SHA-256 of the bearer token is stored."""

    token_hash: str                  # unique
    user_id: str
    created_at: datetime
    expires_at: datetime             # TTL index: MongoDB removes the document


class JobDoc(TypedDict):
    id: str                          # j_...
    user_id: str                     # the recruiter who owns it
    slug: str                        # unique; the public link
    title: str
    location: str
    employment_type: str
    description: str
    requirements: list[str]
    status: str                      # draft | open | closed
    assessment: dict[str, Any]       # {"time_limit_minutes", "questions": [...]}
    interview_question_count: int
    created_at: datetime
    updated_at: datetime


class ApplicationDoc(TypedDict, total=False):
    """One candidate's application to one job, through every step.

    The parts that are only read and written together (resume analysis, the
    graded assessment, the interview transcript) are embedded. The three part
    scores are also top-level fields so lists never load the embedded parts.
    """

    id: str                          # a_...
    job_id: str
    token: str                       # unique; the secret in the candidate link
    name: str
    email: str
    # The duplicate-apply key, unique per job. Absent when there is no email,
    # or when a recruiter knowingly adds a second application for an address.
    email_lower: str
    phone: str
    notes: str
    stage: str
    candidate_user_id: str | None    # the candidate account it is linked to
    resume_text: str
    resume: dict[str, Any]           # see services/application_service.py
    analysis_status: str
    resume_score: int | None
    assessment_score: int | None
    interview_score: int | None
    assessment: dict[str, Any] | None
    assessment_started_at: datetime | None
    interview: dict[str, Any] | None
    interview_busy_since: datetime | None
    created_at: datetime
    updated_at: datetime


class SavedJobDoc(TypedDict):
    id: str                          # s_...
    user_id: str
    kind: str                        # hirevexa | live
    ref: str                         # job slug or live job id
    title: str
    company: str
    location: str | None
    url: str | None
    saved_at: datetime


def utcnow() -> datetime:
    """The current UTC time, at millisecond precision and strictly increasing.

    MongoDB stores datetimes in milliseconds, so truncating here keeps a value
    in memory equal to the value read back. Strictly increasing matters for
    "newest first" lists: two records written in the same millisecond would
    otherwise come back in arbitrary order. The clock is per process, which
    matches how the app runs (one process, see the Dockerfile).
    """
    global _last_moment
    now = datetime.now(timezone.utc)
    now = now.replace(microsecond=now.microsecond // 1000 * 1000)
    with _clock_lock:
        if now <= _last_moment:
            now = _last_moment + _MILLISECOND
        _last_moment = now
    return now


def iso(moment: datetime | None) -> str | None:
    """A UTC datetime as the API prints it: ``2026-12-12T10:00:00Z``."""
    return moment.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if moment else None


def new_id(prefix: str) -> str:
    """A random, URL-safe record id such as ``a_5c1f0e9b7a3d2c44``."""
    return f"{prefix}_{secrets.token_hex(_ID_BYTES)}"


def new_candidate_token() -> str:
    """The secret in a candidate's private link. 192 random bits."""
    return f"c_{secrets.token_urlsafe(24)}"


def has_assessment(job: Record) -> bool:
    """A job without questions has no assessment step."""
    return bool((job.get("assessment") or {}).get("questions"))
