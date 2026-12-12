"""Helpers shared by the repositories."""
from __future__ import annotations

import re
from collections.abc import Iterable, Mapping
from typing import Any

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
