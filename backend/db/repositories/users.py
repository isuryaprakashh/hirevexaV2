"""The ``users`` collection: recruiters, candidates and admins."""
from __future__ import annotations

from collections.abc import Iterable
from datetime import datetime
from typing import Any

from pymongo import ReturnDocument
from pymongo.collection import Collection
from pymongo.errors import DuplicateKeyError

from db.client import get_db
from db.documents import Record, new_id, utcnow
from db.indexes import USERS
from db.repositories._common import DuplicateError, contains, per_day, record, records

# A saved resume's text can be 100 KB; it is loaded only when it is needed.
_WITHOUT_RESUME_TEXT = {"resume.text": 0}


def _users() -> Collection:
    return get_db()[USERS]


def create(*, name: str, email: str, password_hash: str, role: str, company: str = "") -> Record:
    """Insert an account. Raises ``DuplicateError`` when the email is taken."""
    document = {
        "_id": new_id("u"),
        "name": name,
        "email": email,
        "email_lower": email.lower(),
        "company": company,
        "password_hash": password_hash,
        "role": role,
        "disabled": False,
        "created_at": utcnow(),
        "phone": None,
        "headline": None,
        "location": None,
        "resume": None,
    }
    try:
        _users().insert_one(document)
    except DuplicateKeyError:
        raise DuplicateError("email") from None
    return record(document)


def get(user_id: str, *, with_resume_text: bool = False) -> Record | None:
    projection = None if with_resume_text else _WITHOUT_RESUME_TEXT
    return record(_users().find_one({"_id": user_id}, projection))


def by_email(email: str) -> Record | None:
    return record(_users().find_one({"email_lower": email.lower()}, _WITHOUT_RESUME_TEXT))


def by_ids(user_ids: Iterable[str]) -> dict[str, Record]:
    """``{id: user}`` for the given ids, in one query."""
    found = _users().find({"_id": {"$in": list(set(user_ids))}}, _WITHOUT_RESUME_TEXT)
    return {user["id"]: user for user in records(found)}


def update(user_id: str, fields: dict[str, Any]) -> Record | None:
    """Set ``fields`` on a user and return the updated document."""
    return record(_users().find_one_and_update(
        {"_id": user_id}, {"$set": fields},
        projection=_WITHOUT_RESUME_TEXT, return_document=ReturnDocument.AFTER,
    ))


def delete(user_id: str) -> None:
    _users().delete_one({"_id": user_id})


def ids_matching(term: str, *fields: str) -> list[str]:
    """Ids of users for whom any of ``fields`` contains ``term``."""
    condition = {"$or": [{name: contains(term)} for name in fields]}
    return [user["_id"] for user in _users().find(condition, {"_id": 1})]


def _search_filter(q: str, role: str | None) -> dict[str, Any]:
    conditions: list[dict[str, Any]] = [
        {"$or": [{"name": contains(term)}, {"email": contains(term)}, {"company": contains(term)}]}
        for term in q.split()
    ]
    if role:
        conditions.append({"role": role})
    return {"$and": conditions} if conditions else {}


def search(q: str, role: str | None, *, skip: int, limit: int) -> tuple[list[Record], int]:
    """One page of users, newest first, and the total that match."""
    condition = _search_filter(q, role)
    cursor = _users().find(condition, _WITHOUT_RESUME_TEXT).sort("created_at", -1).skip(skip).limit(limit)
    return records(cursor), _users().count_documents(condition)


def count(role: str | None = None) -> int:
    return _users().count_documents({"role": role} if role else {})


def daily_signups(since: datetime, roles: Iterable[str]) -> dict[tuple[str, str], int]:
    """``{("YYYY-MM-DD", role): accounts created}`` for the given roles since ``since``."""
    return per_day(_users(), since, {"role": {"$in": list(roles)}}, group_field="role")
