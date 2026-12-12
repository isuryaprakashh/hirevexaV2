"""The ``auth_tokens`` collection: login sessions, stored as token hashes."""
from __future__ import annotations

from datetime import datetime

from pymongo.collection import Collection

from db.client import get_db
from db.documents import utcnow
from db.indexes import AUTH_TOKENS


def _tokens() -> Collection:
    return get_db()[AUTH_TOKENS]


def create(token_hash: str, user_id: str, expires_at: datetime) -> None:
    _tokens().insert_one({
        "token_hash": token_hash, "user_id": user_id, "created_at": utcnow(), "expires_at": expires_at,
    })


def user_id_for(token_hash: str) -> str | None:
    """The owner of a live session.

    The expiry is checked here as well: the TTL index removes expired
    documents in a background pass that can lag by a minute.
    """
    session = _tokens().find_one(
        {"token_hash": token_hash, "expires_at": {"$gt": utcnow()}}, {"user_id": 1}
    )
    return session["user_id"] if session else None


def delete(token_hash: str) -> None:
    _tokens().delete_one({"token_hash": token_hash})


def delete_for_user(user_id: str) -> int:
    """Revoke every session of a user. Returns how many were removed."""
    return _tokens().delete_many({"user_id": user_id}).deleted_count
