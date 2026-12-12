"""Recruiter sign-up, sign-in and session routes."""
from __future__ import annotations

from flask import Blueprint, g, jsonify
from sqlalchemy import select

from api.serializers import user_view
from api.validation import email_field, json_body, line_field, string_field
from config import Config
from db import User, session_scope
from errors import Conflict, Unauthorized, ValidationError
from security import auth
from security.rate_limit import rate_limit

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def _password(data: dict) -> str:
    """The password exactly as typed (never trimmed), within the length limits."""
    password = data.get("password")
    if not isinstance(password, str) or not password:
        raise ValidationError("Password is required")
    if len(password) > Config.MAX_PASSWORD_CHARS:
        raise ValidationError(f"Password is too long (max {Config.MAX_PASSWORD_CHARS} characters)")
    return password


@auth_bp.route("/register", methods=["POST"])
@rate_limit("auth", "RATE_LIMIT_AUTH_PER_MINUTE")
def register():
    """Body: ``{name, email, password, company?}`` -> ``{token, user}``."""
    data = json_body()
    name = line_field(data, "name", max_chars=Config.MAX_NAME_CHARS, label="Name")
    email = email_field(data)
    company = line_field(
        data, "company", max_chars=Config.MAX_SHORT_FIELD_CHARS, required=False, label="Company"
    )
    password = _password(data)
    if len(password) < Config.MIN_PASSWORD_CHARS:
        raise ValidationError(f"Password must be at least {Config.MIN_PASSWORD_CHARS} characters")

    password_hash = auth.hash_password(password)   # slow by design: before the transaction
    with session_scope() as session:
        if session.scalar(select(User.id).where(User.email == email)) is not None:
            raise Conflict("An account with this email already exists", code="email_taken")
        user = User(name=name, email=email, company=company, password_hash=password_hash)
        session.add(user)
        session.flush()
        token = auth.issue_token(session, user)
    return jsonify({"token": token, "user": user_view(user)}), 201


@auth_bp.route("/login", methods=["POST"])
@rate_limit("auth", "RATE_LIMIT_AUTH_PER_MINUTE")
def login():
    """Body: ``{email, password}`` -> ``{token, user}``."""
    data = json_body()
    email = string_field(data, "email", max_chars=Config.MAX_EMAIL_CHARS, label="Email").lower()
    password = _password(data)
    with session_scope() as session:
        user = session.scalars(select(User).where(User.email == email)).first()
    # One message for "no such account" and "wrong password".
    if not auth.verify_password(user, password):
        raise Unauthorized("Email or password is incorrect", code="invalid_credentials")
    with session_scope() as session:
        token = auth.issue_token(session, user)
    return jsonify({"token": token, "user": user_view(user)})


@auth_bp.route("/me", methods=["GET"])
@auth.require_auth
def me():
    return jsonify({"user": user_view(auth.current_user())})


@auth_bp.route("/logout", methods=["POST"])
@auth.require_auth
def logout():
    with session_scope() as session:
        auth.revoke_token(session, g.auth_token)
    return jsonify({"ok": True})
