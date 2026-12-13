"""One JSON error shape for the whole API.

Every failure is answered as ``{"error": {"code": "snake_case", "message":
"Human readable"}}`` with a 4xx/5xx status: errors raised on purpose
(``AppError``), unreadable uploads, an unreachable AI engine or database
(503), Flask's own 404 /
405 / 413, and anything unexpected. Unexpected exceptions are logged with a
traceback and answered with a generic message, so internals never reach the
browser.
"""
from __future__ import annotations

import logging

from flask import Flask, jsonify
from werkzeug.exceptions import HTTPException

from db import DatabaseError, is_outage
from errors import AppError
from security.rate_limit import RateLimited
from services.file_service import FileExtractionError
from services.llm_service import LLMError

logger = logging.getLogger(__name__)

AI_UNAVAILABLE_MESSAGE = (
    "The AI engine is not reachable. Start Ollama (or configure Gemini) and try again."
)
DATABASE_UNAVAILABLE_MESSAGE = "The database is not reachable right now. Please try again in a moment."

# Stable codes and client-safe messages for the HTTP errors Flask raises itself.
_HTTP_ERRORS = {
    400: ("bad_request", "The request could not be understood"),
    404: ("not_found", "Not found"),
    405: ("method_not_allowed", "Method not allowed"),
    413: ("payload_too_large", "The upload is too large"),
    415: ("unsupported_media_type", "Unsupported media type"),
}


def error_response(code: str, message: str, status: int):
    return jsonify({"error": {"code": code, "message": message}}), status


def register_error_handlers(app: Flask) -> None:
    @app.errorhandler(AppError)
    def handle_app_error(error: AppError):
        return error_response(error.code, error.message, error.status)

    @app.errorhandler(RateLimited)
    def handle_rate_limited(error: RateLimited):
        response, status = error_response(error.code, error.message, error.status)
        response.headers["Retry-After"] = str(error.retry_after)
        return response, status

    @app.errorhandler(FileExtractionError)
    def handle_file_error(error: FileExtractionError):
        return error_response("invalid_file", str(error), 400)

    @app.errorhandler(LLMError)
    def handle_llm_error(error: LLMError):
        logger.warning("LLM unavailable: %s", error)
        return error_response("ai_unavailable", AI_UNAVAILABLE_MESSAGE, 503)

    @app.errorhandler(DatabaseError)
    def handle_database_error(error: DatabaseError):
        if is_outage(error):
            # The type is enough to diagnose; driver messages can name hosts.
            logger.warning("Database unavailable: %s", type(error).__name__)
            return error_response("database_unavailable", DATABASE_UNAVAILABLE_MESSAGE, 503)
        logger.exception("Database error: %s", type(error).__name__)
        return error_response("internal_error", "Internal server error", 500)

    @app.errorhandler(HTTPException)
    def handle_http_error(error: HTTPException):
        status = error.code or 500
        code, message = _HTTP_ERRORS.get(status, ("http_error", error.name))
        return error_response(code, message, status)

    @app.errorhandler(Exception)
    def handle_unexpected_error(error: Exception):
        logger.exception("Unhandled error: %s", error)
        return error_response("internal_error", "Internal server error", 500)
