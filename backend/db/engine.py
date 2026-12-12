"""Database engine and session handling.

One engine per process, created from ``Config.DATABASE_URL``. Code that needs
the database opens a short unit of work::

    with session_scope() as session:
        job = session.get(Job, job_id)
        job.title = "New title"
    # committed here; rolled back if the block raised

Sessions are never held across slow work (LLM calls, SMTP): read what is
needed, leave the block, do the slow part, then open a second block to write.
That keeps SQLite's single writer free and makes the code safe under the
threaded server, where every request and the background workers run on their
own thread with their own session and pooled connection.

SQLite is tuned for that concurrency on every new connection: WAL journal
(readers do not block the writer), foreign keys on (SQLite's default is off)
and a busy timeout so a second writer waits instead of failing.

Schema changes: tables are created on startup and a one-row ``schema_info``
table records ``SCHEMA_VERSION``. There are no migrations. Starting against a
database written by a different schema version fails with a clear message
instead of corrupting data; bump the constant whenever a model changes shape.
"""
from __future__ import annotations

import logging
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from sqlalchemy import Engine, create_engine, event, select
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from config import Config
from db.models import Base, SchemaInfo

logger = logging.getLogger(__name__)

SCHEMA_VERSION = 1
_SQLITE_BUSY_TIMEOUT_SECONDS = 15

_engine: Engine | None = None
_session_factory: sessionmaker[Session] | None = None


def _tune_sqlite(dbapi_connection, _connection_record) -> None:
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA synchronous=NORMAL")   # safe with WAL, far fewer fsyncs
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


def configure(url: str | None = None) -> Engine:
    """(Re)create the process-wide engine. Tests call this with their own URL."""
    global _engine, _session_factory
    if _engine is not None:
        _engine.dispose()
    target = make_url(url or Config.DATABASE_URL)
    options: dict[str, object] = {}
    if target.get_backend_name() == "sqlite":
        options["connect_args"] = {"timeout": _SQLITE_BUSY_TIMEOUT_SECONDS, "check_same_thread": False}
        if target.database in (None, "", ":memory:"):
            # An in-memory database exists per connection: share a single one.
            options["poolclass"] = StaticPool
        else:
            Path(target.database).parent.mkdir(parents=True, exist_ok=True)
    else:
        options["pool_pre_ping"] = True
    _engine = create_engine(target, **options)
    if target.get_backend_name() == "sqlite":
        event.listen(_engine, "connect", _tune_sqlite)
    # Objects stay readable after commit, so a view can be built from them
    # once the transaction is over.
    _session_factory = sessionmaker(_engine, expire_on_commit=False)
    return _engine


def get_engine() -> Engine:
    return _engine if _engine is not None else configure()


def init_db() -> None:
    """Create missing tables and verify the schema version."""
    engine = get_engine()
    Base.metadata.create_all(engine)
    with session_scope() as session:
        stored = session.scalars(select(SchemaInfo)).first()
        if stored is None:
            session.add(SchemaInfo(version=SCHEMA_VERSION))
        elif stored.version != SCHEMA_VERSION:
            raise RuntimeError(
                f"The database has schema version {stored.version} but this code needs "
                f"{SCHEMA_VERSION}. There are no automatic migrations: migrate the data by "
                "hand, or point DATABASE_URL at a new database."
            )
    logger.info("Database ready (%s)", engine.url.render_as_string(hide_password=True))


@contextmanager
def session_scope() -> Iterator[Session]:
    """A transactional unit of work: commit on success, roll back on error."""
    if _session_factory is None:
        configure()
    session = _session_factory()
    try:
        yield session
        session.commit()
    except BaseException:
        session.rollback()
        raise
    finally:
        session.close()
