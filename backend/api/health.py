"""Health check.

``/api/health`` is called by Docker every few seconds, so it only reports
configuration and never contacts Ollama, Gemini or the database.
"""
from __future__ import annotations

from flask import Blueprint, jsonify

from config import Config
from rag.pipeline import rag_pipeline
from services.llm_service import llm_service

health_bp = Blueprint("health", __name__, url_prefix="/api")


@health_bp.route("/health", methods=["GET"])
def health():
    """Which engines are configured: ``{status, llm, embeddings}``.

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
    return jsonify({
        "status": "ok",
        "llm": llm,
        "embeddings": {"provider": provider or None, "model": model.split(":")[0] or None},
    })
