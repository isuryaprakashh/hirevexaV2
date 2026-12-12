"""Hirevexa backend entry point.

``create_app()`` builds the Flask application; ``app`` is the instance served
by gunicorn (``gunicorn app:app``). Running this file directly starts the
development server.
"""
from __future__ import annotations

import logging

from flask import Flask
from flask_cors import CORS
from werkzeug.middleware.proxy_fix import ProxyFix

from config import Config

# Configured before the service modules are imported, because they log their
# setup (which AI engines are available) at import time.
logging.basicConfig(
    level=getattr(logging, Config.LOG_LEVEL, logging.INFO),
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)

from api import register_api  # noqa: E402  (must follow logging setup)
from db import init_db  # noqa: E402
from services import application_service  # noqa: E402

logger = logging.getLogger(__name__)

_LOOPBACK_HOSTS = ("127.0.0.1", "localhost", "::1")


def create_app() -> Flask:
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = Config.MAX_CONTENT_LENGTH
    app.url_map.strict_slashes = False
    if Config.TRUSTED_PROXY_COUNT:
        # Makes request.remote_addr the real client behind that many proxies.
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=Config.TRUSTED_PROXY_COUNT)
    CORS(
        app,
        resources={r"/api/*": {"origins": Config.CORS_ORIGINS}},
        allow_headers=["Authorization", "Content-Type"],
        methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        expose_headers=["Retry-After"],
        max_age=600,
    )
    register_api(app)
    init_db()
    # Analyses that were queued or running when the process last stopped.
    requeued = application_service.resume_pending_analyses()
    if requeued:
        logger.info("Re-queued %d pending resume analyses", requeued)
    return app


app = create_app()


if __name__ == "__main__":
    debug = Config.DEBUG
    if debug and Config.HOST not in _LOOPBACK_HOSTS:
        # The Werkzeug debugger lets anyone who can reach it run code.
        logger.warning(
            "FLASK_DEBUG is on but FLASK_HOST=%s is reachable from the network. "
            "Starting with debug OFF. Use FLASK_HOST=127.0.0.1 to debug.",
            Config.HOST,
        )
        debug = False
    logger.info("Starting %s on %s:%s (debug=%s)", Config.APP_NAME, Config.HOST, Config.PORT, debug)
    logger.info("Allowed CORS origins: %s", Config.CORS_ORIGINS)
    # threaded=True is Flask's default; stated because the design relies on it.
    app.run(host=Config.HOST, port=Config.PORT, debug=debug, threaded=True)
