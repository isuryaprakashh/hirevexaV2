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
from db.repositories._common import DuplicateError, per_day, record, records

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


def finish_analysis(application_id: str, status: str, score: int | None, analysis: dict[str, Any]) -> None:
    """Store the background analysis next to the parser's fields under ``resume``."""
    changes: dict[str, Any] = {"analysis_status": status, "resume_score": score, "updated_at": utcnow()}
    changes.update({f"resume.{key}": value for key, value in analysis.items()})
    _applications().update_one({"_id": application_id}, {"$set": changes})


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


StageMove = tuple[tuple[str, ...], str]   # (from any of these stages, to this stage)


def _set_once(
    condition: dict[str, Any],
    changes: dict[str, Any],
    *,
    advance: StageMove | None,
    push: dict[str, Any] | None = None,
) -> bool:
    """Apply ``changes`` where ``condition`` holds, moving the stage in the same write.

    The stage moves only from one of the ``advance`` source stages (a stage
    the recruiter chose is kept), so that is tried as a first, stricter write;
    when the stage is something else the second write applies ``changes``
    alone. Each write is atomic, so of two racing requests exactly one wins.
    """
    update: dict[str, Any] = {"$set": {**changes, "updated_at": utcnow()}}
    if push:
        update["$push"] = push
    attempts = [(condition, update)]
    if advance:
        from_stages, to_stage = advance
        attempts.insert(0, (
            {**condition, "stage": {"$in": list(from_stages)}},
            {**update, "$set": {**update["$set"], "stage": to_stage}},
        ))
    for attempt_condition, attempt_update in attempts:
        if _applications().find_one_and_update(attempt_condition, attempt_update, projection={"_id": 1}):
            return True
    return False


def store_assessment(
    application_id: str,
    submission: dict[str, Any],
    score: int | None,
    *,
    advance: StageMove,
) -> bool:
    """Store the one submission. ``False`` when one is already stored."""
    return _set_once(
        {"_id": application_id, "assessment": None},
        {"assessment": submission, "assessment_score": score},
        advance=advance,
    )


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
    answered_before: int,
    turn: dict[str, Any],
    next_question: str | None,
    status: str,
    score: int | None,
    advance: StageMove | None = None,
) -> bool:
    """Append an answered turn, move to the next question and release the lock.

    ``answered_before`` is the number of turns the answer was given after: an
    answer whose lock was taken over (its request was presumed dead) cannot
    add a second turn for the same question. ``advance`` is given with the
    last answer. ``False`` when nothing was written (deleted meanwhile, or the
    turn was already recorded).
    """
    return _set_once(
        {"_id": application_id, "interview.turns": {"$size": answered_before}},
        {
            "interview.current_question": next_question,
            "interview.status": status,
            "interview_score": score,
            "interview_busy_since": None,
        },
        advance=advance,
        push={"interview.turns": turn},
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


def stage_totals() -> dict[str, int]:
    """``{stage: number of applications}`` over every application, all stages present."""
    totals = dict.fromkeys(STAGES, 0)
    for row in _applications().aggregate([{"$group": {"_id": "$stage", "count": {"$sum": 1}}}]):
        if row["_id"] in totals:
            totals[row["_id"]] = row["count"]
    return totals


def count(created_since: datetime | None = None) -> int:
    condition = {"created_at": {"$gte": created_since}} if created_since else {}
    return _applications().count_documents(condition)


def daily_counts(since: datetime) -> dict[str, int]:
    """``{"YYYY-MM-DD": applications created that UTC day}`` from ``since`` on."""
    return per_day(_applications(), since)
