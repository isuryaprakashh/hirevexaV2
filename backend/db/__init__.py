"""Persistence: the MongoDB client, the indexes and the repositories.

``api/`` and ``services/`` talk to the repositories in ``db.repositories`` and
never to the driver. Documents come back as plain dicts shaped like the
``TypedDict`` classes in ``db.documents``.
"""
from __future__ import annotations

import logging

from db.client import (
    DatabaseConfigError,
    DatabaseError,
    DatabaseUnavailable,
    get_db,
    is_outage,
    ping,
    use_client,
    validate_uri,
)

logger = logging.getLogger(__name__)

__all__ = [
    "DatabaseConfigError", "DatabaseError", "DatabaseUnavailable", "get_db", "init_db", "is_outage",
    "ping", "use_client", "validate_uri",
]


def init_db() -> bool:
    """Connect and create missing indexes. ``False`` (logged) when the server is unreachable.

    A wrong or missing connection string raises ``DatabaseConfigError``: that
    is a setup mistake the owner must fix, not an outage to ride out. After an
    outage the indexes are created by the first operation that reaches the
    server (see ``db.client.get_db``).
    """
    try:
        database = get_db()
    except DatabaseError as error:
        # Only the exception type is logged: driver messages can name hosts.
        logger.error(
            "MongoDB is not reachable (%s). The API answers 503 for data routes until it is. "
            "On Atlas, check Network Access (this machine's public IP address must be on the "
            "IP access list), that the cluster is running, and the user name and password "
            "in MONGODB_URI.",
            type(error).__name__,
        )
        return False
    logger.info("MongoDB ready (database %s)", database.name)
    return True
