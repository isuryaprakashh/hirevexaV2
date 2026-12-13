"""Accounts: registration, sign-in, the admin bootstrap and disabling users.

Candidate accounts are optional for applying. An application belongs to a
candidate account only when it was made while signed in. Earlier anonymous
applications are deliberately NOT attached by matching the email address:
without email verification, whoever registered an address first would see
another person's applications and their private links.
"""
from __future__ import annotations

import logging

from config import Config
from db.documents import ROLE_ADMIN, Record
from db.repositories import DuplicateError, users
from errors import AccountDisabled, Conflict, NotFound, Unauthorized
from security import auth

logger = logging.getLogger(__name__)


def register(*, name: str, email: str, password: str, role: str, company: str = "") -> tuple[Record, str]:
    """Create an account and sign it in. Returns ``(user, bearer token)``."""
    try:
        user = users.create(
            name=name, email=email, password_hash=auth.hash_password(password), role=role, company=company,
        )
    except DuplicateError:
        raise Conflict("An account with this email already exists", code="email_taken") from None
    return user, auth.issue_token(user["id"])


def login(email: str, password: str) -> tuple[Record, str]:
    """Check the password, then the account state. Returns ``(user, bearer token)``.

    The password is checked first so that "disabled" is only revealed to
    someone who knows it; a wrong password and an unknown email share one
    message.
    """
    user = users.by_email(email)
    if not auth.verify_password(user, password):
        raise Unauthorized("Email or password is incorrect", code="invalid_credentials")
    if user["disabled"]:
        raise AccountDisabled()
    return user, auth.issue_token(user["id"])


def ensure_admin(email: str, password: str | None) -> str:
    """Make ``email`` an admin account. Returns what happened, for the log.

    A new account is created with ``password``. An existing account is
    promoted (and re-enabled) and keeps its own password, so a password left
    in the environment cannot silently reset it.
    """
    email = email.strip().lower()
    existing = users.by_email(email)
    if existing is not None:
        if existing["role"] == ROLE_ADMIN and not existing["disabled"]:
            return f"Admin account {email} already exists"
        users.update(existing["id"], {"role": ROLE_ADMIN, "disabled": False})
        return f"Account {email} already existed and was promoted to admin; its password was not changed"
    if not password or len(password) < Config.MIN_PASSWORD_CHARS:
        raise ValueError(f"The admin password must be at least {Config.MIN_PASSWORD_CHARS} characters")
    try:
        users.create(
            name="Administrator", email=email, password_hash=auth.hash_password(password), role=ROLE_ADMIN,
        )
    except DuplicateError:   # created by a parallel start in between
        return ensure_admin(email, None)
    return f"Admin account {email} created"


def bootstrap_admin() -> None:
    """Create or promote the admin named by ``ADMIN_EMAIL`` / ``ADMIN_PASSWORD`` on startup.

    Never logs the password. A half-configured pair or a short password is
    reported and skipped rather than stopping the server.
    """
    email, password = Config.ADMIN_EMAIL, Config.ADMIN_PASSWORD
    if not email and not password:
        return
    if not email or not password:
        logger.warning("Set both ADMIN_EMAIL and ADMIN_PASSWORD to create the admin account; skipped.")
        return
    try:
        logger.info("%s", ensure_admin(email, password))
    except ValueError as error:
        logger.error("Admin account not created: %s (ADMIN_PASSWORD in backend/.env).", error)


def set_disabled(actor: Record, user_id: str, disabled: bool) -> Record:
    """Disable or re-enable an account. Disabling signs it out everywhere."""
    if user_id == actor["id"] and disabled:
        raise Conflict("You cannot disable your own account", code="cannot_disable_self")
    user = users.update(user_id, {"disabled": disabled})
    if user is None:
        raise NotFound("User not found")
    if disabled:
        auth.revoke_all_tokens(user_id)
    return user
