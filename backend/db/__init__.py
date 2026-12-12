"""Persistence: the MongoDB client, the indexes and the repositories.

``api/`` and ``services/`` talk to the repositories in ``db.repositories`` and
never to the driver. Documents come back as plain dicts shaped like the
``TypedDict`` classes in ``db.documents``.
"""
from __future__ import annotations

import logging

from db.client import DatabaseConfigError, DatabaseError, get_db, ping, use_client, validate_uri
from db.indexes import ensure_indexes

logger = logging.getLogger(__name__)

__all__ = [
    "DatabaseConfigError", "DatabaseError", "get_db", "init_db", "ping", "use_client", "validate_uri",
]


def init_db() -> bool:
    """Create missing indexes. ``False`` (logged) when the server is unreachable.

    A wrong or missing connection string raises ``DatabaseConfigError``: that
    is a setup mistake the owner must fix, not an outage to ride out.
    """
    try:
        ensure_indexes(get_db())
    except DatabaseError as error:
        # The driver's message lists host names only, never credentials.
        logger.error(
            "MongoDB is not reachable; the API will answer 503 for data routes until it is. "
            "On Atlas, check Network Access (your current IP address must be on the IP "
            "allowlist), that the cluster is running, and the user name and password in "
            "MONGODB_URI. Driver error: %s",
            type(error).__name__,
        )
        return False
    logger.info("MongoDB ready (database %s)", get_db().name)
    return True
