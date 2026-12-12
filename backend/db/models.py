"""The four tables behind the hiring loop.

``User`` (a recruiter) owns ``Job`` rows; each job has ``Application`` rows,
one per candidate. ``AuthToken`` holds login sessions.

An application is one candidate's whole journey, so the parts that are only
ever read and written together (resume analysis, the graded assessment, the
interview transcript) are JSON columns rather than extra tables. The three
part scores are also kept as plain integer columns so lists and statistics
never have to load the JSON.

IDs are random, prefixed strings (``j_3f9a...``): opaque to clients and not
guessable by counting.
"""
from __future__ import annotations

import secrets
from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, deferred, mapped_column, relationship
from sqlalchemy.types import TypeDecorator

JOB_STATUSES = ("draft", "open", "closed")
STAGES = ("applied", "assessed", "interviewed", "shortlisted", "rejected", "hired")
ANALYSIS_PENDING = "pending"
ANALYSIS_DONE = "done"
ANALYSIS_FAILED = "failed"

_ID_BYTES = 8


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def iso(moment: datetime | None) -> str | None:
    """A UTC datetime as the API prints it: ``2026-12-12T10:00:00Z``."""
    return moment.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if moment else None


def new_id(prefix: str) -> str:
    """A random, URL-safe record id such as ``a_5c1f0e9b7a3d2c44``."""
    return f"{prefix}_{secrets.token_hex(_ID_BYTES)}"


def new_candidate_token() -> str:
    """The secret in a candidate's private link. 192 random bits."""
    return f"c_{secrets.token_urlsafe(24)}"


class UTCDateTime(TypeDecorator):
    """Timezone-aware UTC datetimes on every backend.

    SQLite stores datetimes without an offset. Values are converted to UTC on
    the way in and tagged as UTC on the way out, so the rest of the code only
    ever sees aware datetimes and can compare them safely.
    """

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("naive datetime given; use db.models.utcnow()")
        return value.astimezone(timezone.utc).replace(tzinfo=None)

    def process_result_value(self, value: datetime | None, dialect) -> datetime | None:
        return value.replace(tzinfo=timezone.utc) if value is not None else None


class Base(DeclarativeBase):
    pass


class SchemaInfo(Base):
    """One row holding the schema version (see ``db/engine.py``)."""

    __tablename__ = "schema_info"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False)


class User(Base):
    """A recruiter account."""

    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: new_id("u"))
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    # Stored lower-cased; uniqueness is therefore case-insensitive.
    email: Mapped[str] = mapped_column(String(254), nullable=False, unique=True, index=True)
    company: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utcnow)

    jobs: Mapped[list[Job]] = relationship(back_populates="owner", cascade="all, delete-orphan")
    tokens: Mapped[list[AuthToken]] = relationship(cascade="all, delete-orphan")


class AuthToken(Base):
    """A login session. Only a SHA-256 of the bearer token is stored, so a
    leaked database does not hand out working sessions."""

    __tablename__ = "auth_tokens"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False)


class Job(Base):
    """A job posting with its assessment and interview settings."""

    __tablename__ = "jobs"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: new_id("j"))
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    slug: Mapped[str] = mapped_column(String(80), nullable=False, unique=True, index=True)
    title: Mapped[str] = mapped_column(String(150), nullable=False)
    location: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    employment_type: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    description: Mapped[str] = mapped_column(Text, nullable=False)
    requirements: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="open", index=True)
    # {"time_limit_minutes", "questions": [...]}; no questions = no assessment step.
    assessment: Mapped[dict] = mapped_column(JSON, nullable=False)
    interview_question_count: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utcnow, onupdate=utcnow
    )

    owner: Mapped[User] = relationship(back_populates="jobs")
    applications: Mapped[list[Application]] = relationship(
        back_populates="job", cascade="all, delete-orphan", passive_deletes=True
    )

    @property
    def has_assessment(self) -> bool:
        return bool((self.assessment or {}).get("questions"))


class Application(Base):
    """One candidate's application to one job, through every step."""

    __tablename__ = "applications"
    __table_args__ = (
        Index("ix_applications_job_stage", "job_id", "stage"),
        Index("ix_applications_job_email", "job_id", "email"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: new_id("a"))
    job_id: Mapped[str] = mapped_column(
        ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    token: Mapped[str] = mapped_column(
        String(64), nullable=False, unique=True, index=True, default=new_candidate_token
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(254), nullable=False, default="")
    phone: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    stage: Mapped[str] = mapped_column(String(16), nullable=False, default="applied")

    # Resume: the text is large and only needed on the detail view, the AI
    # question route and by the interviewer, so it is loaded on access.
    resume_text: Mapped[str] = deferred(mapped_column(Text, nullable=False))
    # Everything under `resume` in the API except the text (see
    # services/application_service.py for the keys).
    resume: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    analysis_status: Mapped[str] = mapped_column(String(16), nullable=False, default=ANALYSIS_PENDING)

    resume_score: Mapped[int | None] = mapped_column(Integer)
    assessment_score: Mapped[int | None] = mapped_column(Integer)
    interview_score: Mapped[int | None] = mapped_column(Integer)

    # `none_as_null` stores Python None as SQL NULL (not the JSON text "null"),
    # which the "only once" guards rely on: UPDATE ... WHERE assessment IS NULL.
    assessment: Mapped[dict | None] = mapped_column(JSON(none_as_null=True))
    # When the candidate first fetched the questions; the time limit runs from here.
    assessment_started_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    interview: Mapped[dict | None] = mapped_column(JSON(none_as_null=True))
    # Set while an interview answer is being evaluated (see interview_service).
    interview_busy_since: Mapped[datetime | None] = mapped_column(UTCDateTime)

    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime, nullable=False, default=utcnow, onupdate=utcnow
    )

    job: Mapped[Job] = relationship(back_populates="applications")
