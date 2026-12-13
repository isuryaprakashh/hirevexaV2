"""The MongoDB connection: one lazily created client per process.

``MongoClient`` is thread-safe and pools its connections, so request threads
and the background workers all share the one created here. It is created on
first use rather than at import, so importing the app never blocks on the
network, and a database that is down at startup does not stop the process:
operations fail with ``DatabaseUnavailable`` (answered as 503) until it is back.

The indexes are part of the data rules (unique emails, one application per
email per job), so ``get_db`` makes sure they exist before the first operation
of the process, and keeps trying on later calls if the server was down at
startup.

The connection string is a secret. It is validated here and never logged or
placed in an error message.
"""
from __future__ import annotations

import logging
import threading

import pymongo
from pymongo import MongoClient
from pymongo.database import Database
from pymongo.errors import ConfigurationError, ConnectionFailure, InvalidURI, PyMongoError

from config import Config
from db.indexes import ensure_indexes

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
_indexes_ready = False
_lock = threading.Lock()
_index_lock = threading.Lock()


class DatabaseConfigError(RuntimeError):
    """``MONGODB_URI`` is missing or unusable. The message is safe to print."""


class DatabaseUnavailable(ConnectionFailure):
    """The server cannot be reached right now (answered as 503)."""


def is_outage(error: PyMongoError) -> bool:
    """Is this a "the database is not reachable" failure rather than a bug?"""
    return isinstance(error, ConnectionFailure) or bool(getattr(error, "timeout", False))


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


def _connect() -> MongoClient:
    validate_uri(Config.MONGODB_URI)
    try:
        return MongoClient(
            Config.MONGODB_URI,
            appname=Config.APP_NAME,
            tz_aware=True,                      # datetimes come back as aware UTC
            serverSelectionTimeoutMS=_SERVER_SELECTION_TIMEOUT_MS,
            connectTimeoutMS=_CONNECT_TIMEOUT_MS,
            socketTimeoutMS=_SOCKET_TIMEOUT_MS,
        )
    except (InvalidURI, ValueError):
        # A password with unescaped ":" or "@" surfaces as a ValueError about
        # the port. The driver's message can quote the string, so it is dropped.
        raise DatabaseConfigError(
            "MONGODB_URI in backend/.env is not a valid MongoDB connection string. "
            "Copy it again from Atlas (Connect > Drivers) and URL-encode special "
            "characters in the password."
        ) from None
    except ConfigurationError:
        # A mongodb+srv:// address is resolved through DNS while the client is
        # built; offline, or with a mistyped cluster name, that fails here.
        # Treated as an outage so the next call tries again.
        raise DatabaseUnavailable(
            "The MongoDB cluster address could not be resolved (DNS). Check the network "
            "and the cluster host name in MONGODB_URI."
        ) from None


def get_client() -> MongoClient:
    """The process-wide client, created from ``Config`` on first use."""
    global _client
    with _lock:
        if _client is None:
            _client = _connect()
        return _client


def get_db() -> Database:
    """The application database, with its indexes in place."""
    global _indexes_ready
    database = get_client()[_database_name]
    if not _indexes_ready:
        # A lock of its own: while the server is down this waits on network
        # timeouts, and the health check's ping must not queue behind it.
        with _index_lock:
            if not _indexes_ready:
                ensure_indexes(database)   # raises while the server is unreachable
                _indexes_ready = True
    return database


def use_client(client: MongoClient | None, database_name: str | None = None) -> None:
    """Replace the process-wide client (tests, scripts; ``None`` rebuilds from ``Config``)."""
    global _client, _database_name, _indexes_ready
    with _lock:
        _client = client
        _database_name = database_name or Config.MONGODB_DB
        _indexes_ready = False


def ping() -> bool:
    """Is the server answering right now? Bounded to well under a health-check timeout."""
    try:
        with pymongo.timeout(_PING_TIMEOUT_SECONDS):
            get_client().admin.command("ping")
    except PyMongoError:
        return False
    return True
