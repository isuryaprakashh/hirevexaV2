"""The ``applications`` collection: one document per candidate per job.

The assessment, the interview and the resume analysis are embedded. The
"once only" rules of the candidate journey are enforced here with conditional
writes: each one names the state it expects in its filter, so of two
simultaneous requests exactly one finds a document to change.
"""
from __future__ import annotations

from collections.abc import Iterable
from datetime import datetime
from typing import Any

from pymongo import ReturnDocument
from pymongo.collection import Collection
from pymongo.errors import DuplicateKeyError

from db.client import get_db
from db.documents import ANALYSIS_PENDING, STAGES, Record, new_candidate_token, new_id, utcnow
from db.indexes import APPLICATIONS
from db.repositories._common import DuplicateError, record, records

_NEWEST_FIRST = [("created_at", -1)]
# Lists need the three score fields only, never the embedded parts.
_SUMMARY = {"resume_text": 0, "resume": 0, "assessment": 0, "interview": 0}
# The candidate's own views need the journey state but not the resume.
_JOURNEY = {"resume_text": 0, "resume": 0}
_WITHOUT_RESUME_TEXT = {"resume_text": 0}


def _applications() -> Collection:
    return get_db()[APPLICATIONS]


# ------------------------------------------------------------------ creation
def create(
    *,
    job_id: str,
    name: str,
    email: str,
    phone: str,
    resume_text: str,
    resume: dict[str, Any],
    candidate_user_id: str | None = None,
    unique_email: bool = True,
) -> Record:
    """Insert an application.

    With ``unique_email`` the email becomes the job's duplicate-apply key and
    ``DuplicateError`` is raised when another application already holds it.
    """
    now = utcnow()
    document: dict[str, Any] = {
        "_id": new_id("a"),
        "job_id": job_id,
        "token": new_candidate_token(),
        "name": name,
        "email": email,
        "phone": phone,
        "notes": "",
        "stage": STAGES[0],
        "candidate_user_id": candidate_user_id,
        "resume_text": resume_text,
        "resume": resume,
        "analysis_status": ANALYSIS_PENDING,
        "resume_score": None,
        "assessment_score": None,
        "interview_score": None,
        "assessment": None,
        "assessment_started_at": None,
        "interview": None,
        "interview_busy_since": None,
        "created_at": now,
        "updated_at": now,
    }
    if email and unique_email:
        document["email_lower"] = email.lower()
    try:
        _applications().insert_one(document)
    except DuplicateKeyError:
        raise DuplicateError("email") from None
    return record(document)


# ------------------------------------------------------------------- lookups
def get(application_id: str, *, with_resume_text: bool = True) -> Record | None:
    projection = None if with_resume_text else _WITHOUT_RESUME_TEXT
    return record(_applications().find_one({"_id": application_id}, projection))


def by_token(token: str, *, with_resume_text: bool = False) -> Record | None:
    projection = None if with_resume_text else _WITHOUT_RESUME_TEXT
    return record(_applications().find_one({"token": token}, projection))


def exists_for_job(job_id: str, *, email: str | None = None, candidate_user_id: str | None = None) -> bool:
    """Has this email address, or this candidate account, already applied to the job?"""
    identities: list[dict[str, Any]] = []
    if email:
        identities.append({"email": email})
    if candidate_user_id:
        identities.append({"candidate_user_id": candidate_user_id})
    if not identities:
        return False
    return _applications().find_one({"job_id": job_id, "$or": identities}, {"_id": 1}) is not None


def list_for_job(job_id: str, stage: str | None = None) -> list[Record]:
    """Summaries of a job's applications, newest first."""
    condition = {"job_id": job_id}
    if stage:
        condition["stage"] = stage
    return records(_applications().find(condition, _SUMMARY).sort(_NEWEST_FIRST))


def recent_for_jobs(job_ids: list[str], limit: int) -> list[Record]:
    cursor = _applications().find({"job_id": {"$in": job_ids}}, _SUMMARY).sort(_NEWEST_FIRST).limit(limit)
    return records(cursor)


def list_for_candidate(user_id: str) -> list[Record]:
    """A candidate's linked applications with their journey state, newest first."""
    return records(_applications().find({"candidate_user_id": user_id}, _JOURNEY).sort(_NEWEST_FIRST))


def pending_analysis_ids() -> list[str]:
    cursor = _applications().find({"analysis_status": ANALYSIS_PENDING}, {"_id": 1})
    return [document["_id"] for document in cursor]


# ------------------------------------------------------------------- updates
def update(application_id: str, fields: dict[str, Any]) -> Record | None:
    """Set recruiter-editable fields and return the full updated application."""
    return record(_applications().find_one_and_update(
        {"_id": application_id}, {"$set": {**fields, "updated_at": utcnow()}},
        return_document=ReturnDocument.AFTER,
    ))


def advance_stage(application_id: str, from_stages: Iterable[str], to_stage: str) -> None:
    """Move to ``to_stage`` only from one of ``from_stages``.

    This is the automatic progression; a stage the recruiter chose is not in
    ``from_stages`` and therefore kept.
    """
    _applications().update_one(
        {"_id": application_id, "stage": {"$in": list(from_stages)}},
        {"$set": {"stage": to_stage, "updated_at": utcnow()}},
    )


def finish_analysis(application_id: str, status: str, score: int | None, analysis: dict[str, Any]) -> None:
    """Store the background analysis next to the parser's fields under ``resume``."""
    changes: dict[str, Any] = {"analysis_status": status, "resume_score": score, "updated_at": utcnow()}
    changes.update({f"resume.{key}": value for key, value in analysis.items()})
    _applications().update_one({"_id": application_id}, {"$set": changes})


def link_candidate(email: str, user_id: str) -> int:
    """Attach every not-yet-linked application made with ``email`` to the account."""
    return _applications().update_many(
        {"email": email, "candidate_user_id": None}, {"$set": {"candidate_user_id": user_id}}
    ).modified_count


def unlink_candidate(user_id: str) -> None:
    _applications().update_many({"candidate_user_id": user_id}, {"$set": {"candidate_user_id": None}})


def delete(application_id: str) -> None:
    _applications().delete_one({"_id": application_id})


def delete_for_jobs(job_ids: list[str]) -> None:
    _applications().delete_many({"job_id": {"$in": job_ids}})


# ---------------------------------------------------------------- assessment
def start_assessment_clock(application_id: str) -> datetime | None:
    """When the candidate first fetched the questions; set on the first call only."""
    _applications().update_one(
        {"_id": application_id, "assessment_started_at": None},
        {"$set": {"assessment_started_at": utcnow()}},
    )
    document = _applications().find_one({"_id": application_id}, {"assessment_started_at": 1})
    return document["assessment_started_at"] if document else None


def store_assessment(application_id: str, submission: dict[str, Any], score: int | None) -> bool:
    """Store the one submission. ``False`` when one is already stored."""
    stored = _applications().find_one_and_update(
        {"_id": application_id, "assessment": None},
        {"$set": {"assessment": submission, "assessment_score": score, "updated_at": utcnow()}},
        projection={"_id": 1},
    )
    return stored is not None


# ----------------------------------------------------------------- interview
def start_interview(application_id: str, state: dict[str, Any]) -> None:
    """Create the interview unless one exists (a second start changes nothing)."""
    _applications().update_one(
        {"_id": application_id, "interview": None},
        {"$set": {"interview": state, "updated_at": utcnow()}},
    )


def claim_interview(application_id: str, stale_before: datetime) -> bool:
    """Take the "an answer is being processed" lock.

    Succeeds when the lock is free or was claimed before ``stale_before``
    (its holder died). ``False`` when another answer holds it.
    """
    claimed = _applications().find_one_and_update(
        {
            "_id": application_id,
            "$or": [{"interview_busy_since": None}, {"interview_busy_since": {"$lt": stale_before}}],
        },
        {"$set": {"interview_busy_since": utcnow()}},
        projection={"_id": 1},
    )
    return claimed is not None


def release_interview(application_id: str) -> None:
    _applications().update_one({"_id": application_id}, {"$set": {"interview_busy_since": None}})


def record_interview_turn(
    application_id: str,
    *,
    turn: dict[str, Any],
    next_question: str | None,
    status: str,
    score: int | None,
) -> None:
    """Append an answered turn, move to the next question and release the lock."""
    _applications().update_one(
        {"_id": application_id, "interview": {"$ne": None}},
        {
            "$push": {"interview.turns": turn},
            "$set": {
                "interview.current_question": next_question,
                "interview.status": status,
                "interview_score": score,
                "interview_busy_since": None,
                "updated_at": utcnow(),
            },
        },
    )


# ---------------------------------------------------------------- statistics
def stage_counts(job_ids: list[str]) -> dict[str, dict[str, int]]:
    """``{job_id: {"total", "applied", ..., "hired"}}`` in one grouped query."""
    counts = {job_id: {"total": 0, **dict.fromkeys(STAGES, 0)} for job_id in job_ids}
    if not job_ids:
        return counts
    rows = _applications().aggregate([
        {"$match": {"job_id": {"$in": job_ids}}},
        {"$group": {"_id": {"job_id": "$job_id", "stage": "$stage"}, "count": {"$sum": 1}}},
    ])
    for row in rows:
        job_counts = counts[row["_id"]["job_id"]]
        job_counts[row["_id"]["stage"]] = row["count"]
        job_counts["total"] += row["count"]
    return counts


def counts_by(field: str, values: Iterable[str]) -> dict[str, int]:
    """``{value: number of applications}`` grouped by ``job_id`` or ``candidate_user_id``."""
    rows = _applications().aggregate([
        {"$match": {field: {"$in": list(values)}}},
        {"$group": {"_id": f"${field}", "count": {"$sum": 1}}},
    ])
    return {row["_id"]: row["count"] for row in rows}


def count(created_since: datetime | None = None) -> int:
    condition = {"created_at": {"$gte": created_since}} if created_since else {}
    return _applications().count_documents(condition)
