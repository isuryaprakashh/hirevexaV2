"""Health check.

``/api/health`` is called by Docker every few seconds, so it reports the AI
configuration without contacting Ollama or Gemini, and checks the database
with one ping bounded well under the health-check timeout. A database that
is down is reported (``database.ok: false``), never raised.
"""
from __future__ import annotations

from flask import Blueprint, jsonify

import db
from config import Config
from rag.pipeline import rag_pipeline
from services.llm_service import llm_service

health_bp = Blueprint("health", __name__, url_prefix="/api")


def engines() -> tuple[dict, dict]:
    """``(llm, embeddings)`` as ``{provider, model}``, from configuration only.

    ``llm`` names the engine tried first (Gemini when enabled, with Ollama as
    its fallback). ``embeddings`` is ``{provider: null, model: null}`` when no
    embedding provider is configured.
    """
    if llm_service.gemini_enabled:
        llm = {"provider": "gemini", "model": Config.AI_MODEL}
    else:
        llm = {"provider": "ollama", "model": Config.OLLAMA_MODEL}
    embedder = rag_pipeline.embedder
    # Embedder names look like "ollama:nomic-embed-text" or "gemini:<model>:<dimensions>".
    provider, _, model = (embedder.name if embedder else "").partition(":")
    return llm, {"provider": provider or None, "model": model.split(":")[0] or None}


@health_bp.route("/health", methods=["GET"])
def health():
    """``{status, llm, embeddings, database: {ok}}``."""
    llm, embeddings = engines()
    return jsonify({
        "status": "ok",
        "llm": llm,
        "embeddings": embeddings,
        "database": {"ok": db.ping()},
    })
