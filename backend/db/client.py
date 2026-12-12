"""The MongoDB connection: one lazily created client per process.

``MongoClient`` is thread-safe and pools its connections, so request threads
and the background workers all share the one created here. It is created on
first use rather than at import, so importing the app never blocks on the
network, and a database that is down at startup does not stop the process:
operations fail with ``DatabaseError`` (answered as 503) until it is back.

The connection string is a secret. It is validated here and never logged or
placed in an error message.
"""
from __future__ import annotations

import logging
import threading

import pymongo
from pymongo import MongoClient
from pymongo.database import Database
from pymongo.errors import InvalidURI, PyMongoError

from config import Config

logger = logging.getLogger(__name__)

# Re-exported so the layers above can catch database failures without
# importing the driver.
DatabaseError = PyMongoError

_PASSWORD_PLACEHOLDER = "<db_password>"
_URI_SCHEMES = ("mongodb://", "mongodb+srv://")
# How long an operation waits for a reachable server before failing.
_SERVER_SELECTION_TIMEOUT_MS = 5_000
_CONNECT_TIMEOUT_MS = 5_000
_SOCKET_TIMEOUT_MS = 20_000
_PING_TIMEOUT_SECONDS = 1.5

_client: MongoClient | None = None
_database_name: str = Config.MONGODB_DB
_lock = threading.Lock()


class DatabaseConfigError(RuntimeError):
    """``MONGODB_URI`` is missing or unusable. The message is safe to print."""


def validate_uri(uri: str) -> None:
    """Refuse a connection string that cannot work, without echoing it."""
    if not uri:
        raise DatabaseConfigError(
            "MONGODB_URI is not set. Add your MongoDB connection string to backend/.env "
            "(Atlas: Connect > Drivers), then start the backend again."
        )
    if _PASSWORD_PLACEHOLDER in uri:
        raise DatabaseConfigError(
            "MONGODB_URI in backend/.env still contains the placeholder <db_password>. "
            "Replace it with the database user's real password (URL-encode special "
            "characters), then start the backend again."
        )
    if not uri.startswith(_URI_SCHEMES):
        raise DatabaseConfigError(
            "MONGODB_URI in backend/.env must start with mongodb:// or mongodb+srv://."
        )


def get_client() -> MongoClient:
    """The process-wide client, created from ``Config`` on first use."""
    global _client
    with _lock:
        if _client is None:
            validate_uri(Config.MONGODB_URI)
            try:
                _client = MongoClient(
                    Config.MONGODB_URI,
                    appname=Config.APP_NAME,
                    tz_aware=True,                      # datetimes come back as aware UTC
                    serverSelectionTimeoutMS=_SERVER_SELECTION_TIMEOUT_MS,
                    connectTimeoutMS=_CONNECT_TIMEOUT_MS,
                    socketTimeoutMS=_SOCKET_TIMEOUT_MS,
                    retryWrites=True,
                )
            except InvalidURI:
                # The driver's message can quote the string, so it is dropped.
                raise DatabaseConfigError(
                    "MONGODB_URI in backend/.env is not a valid MongoDB connection string. "
                    "Copy it again from Atlas (Connect > Drivers) and URL-encode special "
                    "characters in the password."
                ) from None
            # Anything else (e.g. the SRV lookup of a mongodb+srv:// address
            # failing while offline) is an outage: it propagates as a
            # DatabaseError and the next call tries again.
        return _client


def get_db() -> Database:
    return get_client()[_database_name]


def use_client(client: MongoClient | None, database_name: str | None = None) -> None:
    """Replace the process-wide client (tests; ``None`` rebuilds from ``Config``)."""
    global _client, _database_name
    with _lock:
        _client = client
        _database_name = database_name or Config.MONGODB_DB


def ping() -> bool:
    """Is the server answering right now? Bounded to well under a health-check timeout."""
    try:
        with pymongo.timeout(_PING_TIMEOUT_SECONDS):
            get_client().admin.command("ping")
    except PyMongoError:
        return False
    return True
