"""HTTP layer: one Flask blueprint per audience, everything under ``/api``.

* ``auth``, ``jobs``, ``applications`` - recruiter routes (bearer token).
* ``public``                           - candidate routes (private link token).
* ``jobboard``                         - the public job board and fit check.
* ``health``                           - unauthenticated status.

Blueprints only validate input and shape responses; the work happens in
``services/`` and ``jobboard/``.
"""
from __future__ import annotations

from flask import Flask

from api.applications import applications_bp
from api.auth import auth_bp
from api.errors import register_error_handlers
from api.health import health_bp
from api.jobboard import jobboard_bp
from api.jobs import jobs_bp
from api.public import public_bp


def register_api(app: Flask) -> None:
    """Attach every blueprint and the JSON error handlers to ``app``."""
    for blueprint in (health_bp, auth_bp, jobs_bp, applications_bp, public_bp, jobboard_bp):
        app.register_blueprint(blueprint)
    register_error_handlers(app)
