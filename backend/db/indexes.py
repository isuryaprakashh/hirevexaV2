"""Every index the application relies on, created idempotently at startup.

The unique indexes are part of the logic, not an optimisation: they are what
makes "one account per email", "one application per email per job" and "save a
job once" hold when two requests race.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from pymongo import ASCENDING, DESCENDING
from pymongo.database import Database

USERS = "users"
AUTH_TOKENS = "auth_tokens"
JOBS = "jobs"
APPLICATIONS = "applications"
SAVED_JOBS = "saved_jobs"


@dataclass(frozen=True)
class IndexSpec:
    collection: str
    name: str
    keys: list[tuple[str, int]]
    options: dict[str, Any] = field(default_factory=dict)


INDEXES: tuple[IndexSpec, ...] = (
    # Emails are stored lower-cased, so uniqueness is case-insensitive.
    IndexSpec(USERS, "users_email_unique", [("email_lower", ASCENDING)], {"unique": True}),
    IndexSpec(USERS, "users_role_created", [("role", ASCENDING), ("created_at", DESCENDING)]),
    IndexSpec(USERS, "users_created", [("created_at", DESCENDING)]),
    IndexSpec(AUTH_TOKENS, "tokens_hash_unique", [("token_hash", ASCENDING)], {"unique": True}),
    IndexSpec(AUTH_TOKENS, "tokens_user", [("user_id", ASCENDING)]),
    # TTL: MongoDB deletes a session once `expires_at` has passed.
    IndexSpec(AUTH_TOKENS, "tokens_expiry_ttl", [("expires_at", ASCENDING)], {"expireAfterSeconds": 0}),
    IndexSpec(JOBS, "jobs_slug_unique", [("slug", ASCENDING)], {"unique": True}),
    IndexSpec(JOBS, "jobs_owner_created", [("user_id", ASCENDING), ("created_at", DESCENDING)]),
    IndexSpec(JOBS, "jobs_status_created", [("status", ASCENDING), ("created_at", DESCENDING)]),
    # The admin "jobs posted per day" series.
    IndexSpec(JOBS, "jobs_created", [("created_at", DESCENDING)]),
    IndexSpec(APPLICATIONS, "applications_token_unique", [("token", ASCENDING)], {"unique": True}),
    IndexSpec(APPLICATIONS, "applications_job_stage", [("job_id", ASCENDING), ("stage", ASCENDING)]),
    IndexSpec(APPLICATIONS, "applications_job_created", [("job_id", ASCENDING), ("created_at", DESCENDING)]),
    # The duplicate-apply rule. Partial, because applications without an email
    # (added by a recruiter from a resume that has none) must not collide.
    IndexSpec(
        APPLICATIONS, "applications_job_email_unique",
        [("job_id", ASCENDING), ("email_lower", ASCENDING)],
        {"unique": True, "partialFilterExpression": {"email_lower": {"$type": "string"}}},
    ),
    IndexSpec(APPLICATIONS, "applications_candidate", [("candidate_user_id", ASCENDING)]),
    # The admin "applications per day" series and its 7-day count.
    IndexSpec(APPLICATIONS, "applications_created", [("created_at", DESCENDING)]),
    IndexSpec(APPLICATIONS, "applications_analysis_status", [("analysis_status", ASCENDING)]),
    IndexSpec(
        SAVED_JOBS, "saved_jobs_user_kind_ref_unique",
        [("user_id", ASCENDING), ("kind", ASCENDING), ("ref", ASCENDING)], {"unique": True},
    ),
)


def ensure_indexes(database: Database) -> None:
    """Create the indexes that do not exist yet.

    Only missing names are created, so a warm start costs one round trip per
    collection and an index whose definition was changed by hand is left
    alone rather than fought over.
    """
    existing: dict[str, set[str]] = {}
    for spec in INDEXES:
        if spec.collection not in existing:
            existing[spec.collection] = set(database[spec.collection].index_information())
        if spec.name not in existing[spec.collection]:
            database[spec.collection].create_index(spec.keys, name=spec.name, **spec.options)
