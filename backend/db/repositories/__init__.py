"""One module per collection. The only code that talks to the MongoDB driver.

Every function returns plain dicts (``_id`` renamed to ``id``) or simple
values, and takes care of its own timestamps. State changes that must not
race are single conditional writes (``find_one_and_update`` /
``update_one`` with the expected state in the filter), never read-then-write.
"""
from __future__ import annotations

from db.repositories import applications, jobs, saved_jobs, tokens, users
from db.repositories._common import DuplicateError

__all__ = ["DuplicateError", "applications", "jobs", "saved_jobs", "tokens", "users"]
