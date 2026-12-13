"""HTTP layer: one Flask blueprint per audience, everything under ``/api``.

* ``auth``                             - sign-up, sign-in, session (every role).
* ``jobs``, ``applications``           - recruiter routes (role ``recruiter``).
* ``me``                               - candidate account routes (role ``candidate``).
* ``admin``                            - admin console (role ``admin``).
* ``public``                           - candidate routes (private link token).
* ``jobboard``                         - the public job board and free checks.
* ``health``                           - unauthenticated status.

Blueprints only validate input and shape responses; the work happens in
``services/`` and ``jobboard/``.
"""
from __future__ import annotations

from flask import Flask

from api.admin import admin_bp
from api.applications import applications_bp
from api.auth import auth_bp
from api.errors import register_error_handlers
from api.health import health_bp
from api.jobboard import jobboard_bp
from api.jobs import jobs_bp
from api.me import me_bp
from api.public import public_bp


def register_api(app: Flask) -> None:
    """Attach every blueprint and the JSON error handlers to ``app``."""
    for blueprint in (
        health_bp, auth_bp, jobs_bp, applications_bp, me_bp, admin_bp, public_bp, jobboard_bp,
    ):
        app.register_blueprint(blueprint)
    register_error_handlers(app)
