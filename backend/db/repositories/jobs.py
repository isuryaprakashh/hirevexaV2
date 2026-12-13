"""The ``jobs`` collection."""
from __future__ import annotations

from collections.abc import Callable, Iterable
from datetime import datetime
from typing import Any

from pymongo import ReturnDocument
from pymongo.collection import Collection
from pymongo.errors import DuplicateKeyError

from db.client import get_db
from db.documents import Record, new_id, utcnow
from db.indexes import JOBS
from db.repositories._common import DuplicateError, contains, per_day, record, records

_NEWEST_FIRST = [("created_at", -1)]


def _jobs() -> Collection:
    return get_db()[JOBS]


def create(user_id: str, slug: str, fields: dict[str, Any]) -> Record:
    """Insert a job. Raises ``DuplicateError`` when the slug is taken."""
    now = utcnow()
    document = {
        "_id": new_id("j"),
        "user_id": user_id,
        "slug": slug,
        "location": "",
        "employment_type": "",
        "requirements": [],
        "status": "open",
        **fields,
        "created_at": now,
        "updated_at": now,
    }
    try:
        _jobs().insert_one(document)
    except DuplicateKeyError:
        raise DuplicateError("slug") from None
    return record(document)


def get(job_id: str, *, owner_id: str | None = None) -> Record | None:
    """A job by id; with ``owner_id`` only when it belongs to that recruiter."""
    condition = {"_id": job_id}
    if owner_id is not None:
        condition["user_id"] = owner_id
    return record(_jobs().find_one(condition))


def by_slug(slug: str, *, status: str | None = None) -> Record | None:
    condition = {"slug": slug}
    if status is not None:
        condition["status"] = status
    return record(_jobs().find_one(condition))


def by_ids(job_ids: Iterable[str]) -> dict[str, Record]:
    """``{id: job}`` for the given ids, in one query."""
    return {job["id"]: job for job in records(_jobs().find({"_id": {"$in": list(set(job_ids))}}))}


def list_for_owner(user_id: str) -> list[Record]:
    return records(_jobs().find({"user_id": user_id}).sort(_NEWEST_FIRST))


def ids_for_owner(user_id: str) -> list[str]:
    return [job["_id"] for job in _jobs().find({"user_id": user_id}, {"_id": 1})]


def update(job_id: str, fields: dict[str, Any], *, owner_id: str | None = None) -> Record | None:
    """Set ``fields`` and return the updated job, or ``None`` if there is none."""
    condition = {"_id": job_id}
    if owner_id is not None:
        condition["user_id"] = owner_id
    return record(_jobs().find_one_and_update(
        condition, {"$set": {**fields, "updated_at": utcnow()}}, return_document=ReturnDocument.AFTER,
    ))


def delete(job_id: str) -> None:
    _jobs().delete_one({"_id": job_id})


def delete_for_owner(user_id: str) -> None:
    _jobs().delete_many({"user_id": user_id})


def search(
    terms: Iterable[str],
    *,
    fields: Iterable[str],
    owners_for: Callable[[str], list[str]] | None = None,
    status: str | None = None,
    skip: int = 0,
    limit: int,
) -> tuple[list[Record], int]:
    """One page of jobs, newest first, and the total that match.

    Every term must appear (case-insensitively, literally) in one of
    ``fields`` or belong to an owner returned by ``owners_for(term)``, which
    is how searching by company or recruiter works without a join.
    """
    fields = list(fields)
    conditions: list[dict[str, Any]] = []
    for term in terms:
        alternatives: list[dict[str, Any]] = [{name: contains(term)} for name in fields]
        if owners_for is not None:
            alternatives.append({"user_id": {"$in": owners_for(term)}})
        conditions.append({"$or": alternatives})
    if status:
        conditions.append({"status": status})
    condition = {"$and": conditions} if conditions else {}
    cursor = _jobs().find(condition).sort(_NEWEST_FIRST).skip(skip).limit(limit)
    return records(cursor), _jobs().count_documents(condition)


def count(status: str | None = None) -> int:
    return _jobs().count_documents({"status": status} if status else {})


def daily_counts(since: datetime) -> dict[str, int]:
    """``{"YYYY-MM-DD": jobs created that UTC day}`` from ``since`` on."""
    return per_day(_jobs(), since)


def owners_of(user_ids: Iterable[str]) -> dict[str, str]:
    """``{job_id: owner id}`` for every job of the given recruiters."""
    found = _jobs().find({"user_id": {"$in": list(user_ids)}}, {"user_id": 1})
    return {job["_id"]: job["user_id"] for job in found}


def counts_by_owner(user_ids: Iterable[str]) -> dict[str, int]:
    """``{user_id: number of jobs}`` for the given recruiters."""
    rows = _jobs().aggregate([
        {"$match": {"user_id": {"$in": list(user_ids)}}},
        {"$group": {"_id": "$user_id", "count": {"$sum": 1}}},
    ])
    return {row["_id"]: row["count"] for row in rows}
