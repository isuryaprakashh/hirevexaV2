"""Accounts: password hashing, bearer tokens and the route guards.

A token is 256 random bits handed to the client once, at login. The database
keeps only its SHA-256, so tokens cannot be recovered from a database copy.
A plain (unsalted, fast) hash is right here because the input is already
high-entropy; passwords, which are not, go through Werkzeug's scrypt.

Tokens expire ``Config.AUTH_TOKEN_TTL_DAYS`` after login. Logging out deletes
the token, which revokes it immediately; disabling an account deletes all of
its tokens.

Every user has one role. ``require_role`` is the only place the role boundary
is enforced: recruiter, candidate and admin routes each name the role they
accept and everybody else gets 403 ``forbidden``.
"""
from __future__ import annotations

import functools
import hashlib
import secrets
from datetime import timedelta

from flask import g, request
from werkzeug.security import check_password_hash, generate_password_hash

from config import Config
from db.documents import ROLE_ADMIN, ROLE_CANDIDATE, ROLE_RECRUITER, Record, utcnow
from db.repositories import tokens, users
from errors import AccountDisabled, Forbidden, Unauthorized

_BEARER_PREFIX = "bearer "
# Verified when the email is unknown, so a login attempt takes the same time
# whether or not the account exists.
_DUMMY_PASSWORD_HASH = generate_password_hash(secrets.token_urlsafe(16))


def hash_password(password: str) -> str:
    return generate_password_hash(password)   # scrypt with a per-password salt


def verify_password(user: Record | None, password: str) -> bool:
    if user is None:
        check_password_hash(_DUMMY_PASSWORD_HASH, password)
        return False
    return check_password_hash(user["password_hash"], password)


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def issue_token(user_id: str) -> str:
    """Create a login session for the user and return the bearer token."""
    token = secrets.token_urlsafe(32)
    tokens.create(_token_hash(token), user_id, utcnow() + timedelta(days=Config.AUTH_TOKEN_TTL_DAYS))
    return token


def revoke_token(token: str) -> None:
    tokens.delete(_token_hash(token))


def revoke_all_tokens(user_id: str) -> None:
    tokens.delete_for_user(user_id)


def _bearer_token() -> str | None:
    header = request.headers.get("Authorization", "")
    if not header.lower().startswith(_BEARER_PREFIX):
        return None
    return header[len(_BEARER_PREFIX):].strip() or None


def _user_for(token: str) -> Record | None:
    user_id = tokens.user_id_for(_token_hash(token))
    return users.get(user_id) if user_id else None


def _authenticate() -> Record:
    """Resolve the bearer token to ``g.user`` or raise 401 / 403."""
    token = _bearer_token()
    if token is None:
        raise Unauthorized("Sign in to continue")
    user = _user_for(token)
    if user is None:
        raise Unauthorized("Your session has expired. Sign in again.")
    if user["disabled"]:
        raise AccountDisabled()
    g.user = user
    g.auth_token = token
    return user


def require_auth(view):
    """Route guard for any signed-in user: sets ``g.user`` or answers 401.

    ``g.user`` is the user document (without the saved resume text) and
    ``g.auth_token`` the raw token, for logout.
    """

    @functools.wraps(view)
    def wrapped(*args, **kwargs):
        _authenticate()
        return view(*args, **kwargs)

    return wrapped


def require_role(*roles: str):
    """Route guard: a signed-in user whose role is one of ``roles``, else 403."""

    def decorator(view):
        @functools.wraps(view)
        def wrapped(*args, **kwargs):
            if _authenticate()["role"] not in roles:
                raise Forbidden()
            return view(*args, **kwargs)

        return wrapped

    return decorator


require_recruiter = require_role(ROLE_RECRUITER)
require_candidate = require_role(ROLE_CANDIDATE)
require_admin = require_role(ROLE_ADMIN)


def optional_user(role: str) -> Record | None:
    """The signed-in user on a public route, when there is one with ``role``.

    Public routes never demand a login, so a missing, expired or foreign-role
    token simply means "anonymous" here; it is not an error.
    """
    token = _bearer_token()
    user = _user_for(token) if token else None
    if user is None or user["disabled"] or user["role"] != role:
        return None
    return user


def current_user() -> Record:
    return g.user
