"""Sign-up, sign-in and session routes for every role."""
from __future__ import annotations

from flask import Blueprint, g, jsonify

from api.serializers import user_view
from api.validation import email_field, json_body, line_field, string_field
from config import Config
from db.documents import ROLE_CANDIDATE, ROLE_RECRUITER
from errors import ValidationError
from security import auth
from security.rate_limit import rate_limit
from services import account_service

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

# Admins are never self-registered: see ADMIN_EMAIL and scripts/create_admin.py.
_SELF_SERVICE_ROLES = (ROLE_RECRUITER, ROLE_CANDIDATE)


def _password(data: dict) -> str:
    """The password exactly as typed (never trimmed), within the length limits."""
    password = data.get("password")
    if not isinstance(password, str) or not password:
        raise ValidationError("Password is required")
    if len(password) > Config.MAX_PASSWORD_CHARS:
        raise ValidationError(f"Password is too long (max {Config.MAX_PASSWORD_CHARS} characters)")
    return password


def _role(data: dict) -> str:
    role = data.get("role", ROLE_RECRUITER)
    if role not in _SELF_SERVICE_ROLES:
        raise ValidationError("role must be one of: " + ", ".join(_SELF_SERVICE_ROLES))
    return role


@auth_bp.route("/register", methods=["POST"])
@rate_limit("auth", "RATE_LIMIT_AUTH_PER_MINUTE")
def register():
    """Body: ``{name, email, password, company?, role?}`` -> ``{token, user}``."""
    data = json_body()
    name = line_field(data, "name", max_chars=Config.MAX_NAME_CHARS, label="Name")
    email = email_field(data)
    company = line_field(
        data, "company", max_chars=Config.MAX_SHORT_FIELD_CHARS, required=False, label="Company"
    )
    role = _role(data)
    password = _password(data)
    if len(password) < Config.MIN_PASSWORD_CHARS:
        raise ValidationError(f"Password must be at least {Config.MIN_PASSWORD_CHARS} characters")
    user, token = account_service.register(
        name=name, email=email, password=password, role=role,
        company=company if role == ROLE_RECRUITER else "",
    )
    return jsonify({"token": token, "user": user_view(user)}), 201


@auth_bp.route("/login", methods=["POST"])
@rate_limit("auth", "RATE_LIMIT_AUTH_PER_MINUTE")
def login():
    """Body: ``{email, password}`` -> ``{token, user}``."""
    data = json_body()
    email = string_field(data, "email", max_chars=Config.MAX_EMAIL_CHARS, label="Email").lower()
    user, token = account_service.login(email, _password(data))
    return jsonify({"token": token, "user": user_view(user)})


@auth_bp.route("/me", methods=["GET"])
@auth.require_auth
def me():
    return jsonify({"user": user_view(auth.current_user())})


@auth_bp.route("/logout", methods=["POST"])
@auth.require_auth
def logout():
    auth.revoke_token(g.auth_token)
    return jsonify({"ok": True})
