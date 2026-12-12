"""Errors that carry their own HTTP status and machine-readable code.

Any layer may raise an ``AppError``; ``api/errors.py`` turns it into the one
JSON error shape of the API. Keeping the type here (not under ``api/``) lets
services raise it without importing the HTTP layer.
"""
from __future__ import annotations


class AppError(Exception):
    """A client-facing error: ``{"error": {"code", "message"}}`` with ``status``."""

    status = 400
    code = "bad_request"

    def __init__(self, message: str, *, code: str | None = None, status: int | None = None):
        super().__init__(message)
        self.message = message
        if code is not None:
            self.code = code
        if status is not None:
            self.status = status


class ValidationError(AppError):
    """The request was understood but a field is missing or malformed."""

    status = 400
    code = "validation_error"


class Unauthorized(AppError):
    status = 401
    code = "unauthorized"


class NotFound(AppError):
    """Also used when a record exists but belongs to someone else."""

    status = 404
    code = "not_found"

    def __init__(self, message: str = "Not found", **kwargs):
        super().__init__(message, **kwargs)


class Conflict(AppError):
    """The request is valid but not in the current state (e.g. already submitted)."""

    status = 409
    code = "conflict"


class Forbidden(AppError):
    """Signed in, but the route belongs to another role."""

    status = 403
    code = "forbidden"

    def __init__(self, message: str = "Your account cannot do this", **kwargs):
        super().__init__(message, **kwargs)


class AccountDisabled(AppError):
    status = 403
    code = "account_disabled"

    def __init__(self, message: str = "This account has been disabled", **kwargs):
        super().__init__(message, **kwargs)
