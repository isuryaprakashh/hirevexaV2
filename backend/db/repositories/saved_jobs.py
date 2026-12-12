"""The ``saved_jobs`` collection: a candidate's bookmarked listings."""
from __future__ import annotations

from typing import Any

from pymongo.collection import Collection
from pymongo.errors import DuplicateKeyError

from db.client import get_db
from db.documents import Record, new_id, utcnow
from db.indexes import SAVED_JOBS
from db.repositories._common import record, records


def _saved() -> Collection:
    return get_db()[SAVED_JOBS]


def save(user_id: str, kind: str, ref: str, fields: dict[str, Any]) -> tuple[Record, bool]:
    """Bookmark a listing once. Returns ``(saved job, created)``.

    Saving the same ``(kind, ref)`` again returns the existing bookmark; the
    unique index decides, so two simultaneous saves cannot both insert.
    """
    document = {
        "_id": new_id("s"), "user_id": user_id, "kind": kind, "ref": ref, **fields, "saved_at": utcnow(),
    }
    try:
        _saved().insert_one(document)
    except DuplicateKeyError:
        return record(_saved().find_one({"user_id": user_id, "kind": kind, "ref": ref})), False
    return record(document), True


def list_for_user(user_id: str) -> list[Record]:
    return records(_saved().find({"user_id": user_id}).sort("saved_at", -1))


def delete(saved_id: str, user_id: str) -> bool:
    """Remove one of the user's bookmarks. ``False`` when it is not theirs."""
    return _saved().delete_one({"_id": saved_id, "user_id": user_id}).deleted_count == 1


def delete_for_user(user_id: str) -> None:
    _saved().delete_many({"user_id": user_id})
