"""Helpers shared by the repositories."""
from __future__ import annotations

import re
from collections.abc import Iterable, Mapping
from datetime import datetime
from typing import Any

from pymongo.collection import Collection

from db.documents import Record


class DuplicateError(Exception):
    """A unique index refused the write (email, slug, duplicate application...)."""


def record(document: Mapping[str, Any] | None) -> Record | None:
    """A stored document as the rest of the code sees it: ``_id`` becomes ``id``."""
    if document is None:
        return None
    result = dict(document)
    result["id"] = result.pop("_id")
    return result


def records(documents: Iterable[Mapping[str, Any]]) -> list[Record]:
    return [record(document) for document in documents]


def contains(term: str) -> dict[str, str]:
    """A case-insensitive "contains ``term``" condition; the term is literal."""
    return {"$regex": re.escape(term), "$options": "i"}


def per_day(
    collection: Collection,
    since: datetime,
    condition: dict[str, Any] | None = None,
    group_field: str | None = None,
) -> dict[Any, int]:
    """Documents created per UTC day since ``since``, counted on the server.

    Keys are ``"YYYY-MM-DD"``, or ``("YYYY-MM-DD", value)`` when grouping by
    ``group_field`` as well. Days without documents are absent; the caller
    fills the gaps.
    """
    day = {"$dateToString": {"format": "%Y-%m-%d", "date": "$created_at"}}
    key: Any = {"day": day, "group": f"${group_field}"} if group_field else day
    rows = collection.aggregate([
        {"$match": {**(condition or {}), "created_at": {"$gte": since}}},
        {"$group": {"_id": key, "count": {"$sum": 1}}},
    ])
    if group_field:
        return {(row["_id"]["day"], row["_id"]["group"]): row["count"] for row in rows}
    return {row["_id"]: row["count"] for row in rows}
