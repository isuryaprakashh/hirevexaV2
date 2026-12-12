"""Recruiter accounts: password hashing, bearer tokens and the route guard.

A token is 256 random bits handed to the client once, at login. The database
keeps only its SHA-256, so tokens cannot be recovered from a database copy.
A plain (unsalted, fast) hash is right here because the input is already
high-entropy; passwords, which are not, go through Werkzeug's scrypt.

Tokens expire ``Config.AUTH_TOKEN_TTL_DAYS`` after login. Logging out deletes
the token row, which revokes it immediately.
"""
from __future__ import annotations

import functools
import hashlib
import secrets
from datetime import timedelta

from flask import g, request
from sqlalchemy import delete, select
from sqlalchemy.orm import Session
from werkzeug.security import check_password_hash, generate_password_hash

from config import Config
from db import AuthToken, User, session_scope
from db.models import utcnow
from errors import Unauthorized

_BEARER_PREFIX = "bearer "
# Verified when the email is unknown, so a login attempt takes the same time
# whether or not the account exists.
_DUMMY_PASSWORD_HASH = generate_password_hash(secrets.token_urlsafe(16))


def hash_password(password: str) -> str:
    return generate_password_hash(password)   # scrypt with a per-password salt


def verify_password(user: User | None, password: str) -> bool:
    if user is None:
        check_password_hash(_DUMMY_PASSWORD_HASH, password)
        return False
    return check_password_hash(user.password_hash, password)


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def issue_token(session: Session, user: User) -> str:
    """Create a login session for ``user`` and return the bearer token."""
    now = utcnow()
    # Opportunistic clean-up keeps the table from growing with dead sessions.
    session.execute(delete(AuthToken).where(AuthToken.expires_at <= now))
    token = secrets.token_urlsafe(32)
    session.add(AuthToken(
        token_hash=_token_hash(token),
        user_id=user.id,
        expires_at=now + timedelta(days=Config.AUTH_TOKEN_TTL_DAYS),
    ))
    return token


def revoke_token(session: Session, token: str) -> None:
    session.execute(delete(AuthToken).where(AuthToken.token_hash == _token_hash(token)))


def _bearer_token() -> str:
    header = request.headers.get("Authorization", "")
    if not header.lower().startswith(_BEARER_PREFIX):
        raise Unauthorized("Sign in to continue")
    return header[len(_BEARER_PREFIX):].strip()


def require_auth(view):
    """Route guard: resolves the bearer token to ``g.user`` or answers 401.

    ``g.user`` is a detached ``User`` (plain column values only) and
    ``g.auth_token`` the raw token, for logout.
    """

    @functools.wraps(view)
    def wrapped(*args, **kwargs):
        token = _bearer_token()
        with session_scope() as session:
            user = session.scalars(
                select(User)
                .join(AuthToken, AuthToken.user_id == User.id)
                .where(AuthToken.token_hash == _token_hash(token), AuthToken.expires_at > utcnow())
            ).first()
        if user is None:
            raise Unauthorized("Your session has expired. Sign in again.")
        g.user = user
        g.auth_token = token
        return view(*args, **kwargs)

    return wrapped


def current_user() -> User:
    return g.user
