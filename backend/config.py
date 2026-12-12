"""Hirevexa backend configuration.

Every setting is read from the environment (or a local ``.env`` file) exactly
once, here. The rest of the code imports ``Config`` and never touches
``os.environ`` directly, so this file is the single place to look when you want
to know what can be tuned. ``.env.example`` documents the same variables.
"""
from __future__ import annotations

import os

from dotenv import load_dotenv

load_dotenv()


def _env_bool(name: str, default: bool) -> bool:
    return os.environ.get(name, str(default)).strip().lower() in {"1", "true", "yes", "on"}


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, default))
    except ValueError:
        return default


def _env_float(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, default))
    except ValueError:
        return default


def _env_list(name: str, default: str) -> list[str]:
    return [item.strip().lower() for item in os.environ.get(name, default).split(",") if item.strip()]


class Config:
    """Application settings. All attributes are plain class attributes."""

    APP_NAME = "Hirevexa Backend"
    APP_VERSION = "5.0.0"

    # ------------------------------------------------------------------ Flask
    DEBUG = _env_bool("FLASK_DEBUG", False)
    HOST = os.environ.get("FLASK_HOST", "127.0.0.1")
    PORT = _env_int("FLASK_PORT", 5001)
    LOG_LEVEL = os.environ.get("LOG_LEVEL", "INFO").upper()
    FRONTEND_BASE_URL = os.environ.get("FRONTEND_BASE_URL", "http://localhost:5173").rstrip("/")
    # Number of reverse proxies in front of the app that set X-Forwarded-For.
    # 0 (default) means the socket address is the client; set 1 behind nginx so
    # per-IP rate limits see the real client instead of the proxy.
    TRUSTED_PROXY_COUNT = max(0, _env_int("TRUSTED_PROXY_COUNT", 0))

    # -------------------------------------------------------------- Database
    # Everything the app persists lives in MongoDB. The connection string is a
    # secret (it carries the database password): it is read here and never
    # logged. Required; see db/client.py for the checks made at startup.
    MONGODB_URI = os.environ.get("MONGODB_URI", "").strip()
    MONGODB_DB = os.environ.get("MONGODB_DB", "").strip() or "hirevexa"
    # Threads that run resume analysis and send email after a request returns.
    BACKGROUND_WORKERS = max(1, _env_int("BACKGROUND_WORKERS", 2))

    # ------------------------------------------------------------------ Auth
    AUTH_TOKEN_TTL_DAYS = 7
    MIN_PASSWORD_CHARS = 8
    MAX_PASSWORD_CHARS = 200
    # When both are set, this account is created as an admin on startup (or an
    # existing account with that email is promoted; its password is kept).
    ADMIN_EMAIL = os.environ.get("ADMIN_EMAIL", "").strip().lower()
    ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "")

    # --------------------------------------------------------- Rate limiting
    # Requests allowed per client IP per minute. Counters live in this process
    # (see security/rate_limit.py), which is one more reason to run one worker.
    RATE_LIMIT_ENABLED = _env_bool("RATE_LIMIT_ENABLED", True)
    RATE_LIMIT_AUTH_PER_MINUTE = _env_int("RATE_LIMIT_AUTH_PER_MINUTE", 10)
    RATE_LIMIT_PUBLIC_WRITE_PER_MINUTE = _env_int("RATE_LIMIT_PUBLIC_WRITE_PER_MINUTE", 30)
    RATE_LIMIT_RESUME_MATCH_PER_MINUTE = _env_int("RATE_LIMIT_RESUME_MATCH_PER_MINUTE", 5)
    RATE_LIMIT_RESUME_QUALITY_PER_MINUTE = _env_int("RATE_LIMIT_RESUME_QUALITY_PER_MINUTE", 10)

    # Browser origins allowed to call the API (comma-separated).
    # Defaults to the frontend URL, plus its 127.0.0.1 twin for local dev.
    CORS_ORIGINS = [
        origin.strip().rstrip("/")
        for origin in os.environ.get(
            "CORS_ORIGINS",
            ",".join(dict.fromkeys([
                FRONTEND_BASE_URL,
                "http://localhost:5173",
                "http://127.0.0.1:5173",
            ])),
        ).split(",")
        if origin.strip()
    ]

    # ------------------------------------------------- LLM (text generation)
    # Ollama is the default, local engine. Gemini is optional: it is used first
    # when an API key is set AND the `google-genai` package is installed, with
    # Ollama as the fallback.
    OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://localhost:11434").rstrip("/")
    OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "llama3.2")
    # Read timeout for one LLM request, in seconds.
    LLM_TIMEOUT_SECONDS = _env_float("LLM_TIMEOUT_SECONDS", 60.0)

    # Either variable name works; GOOGLE_API_KEY is the historical one here and
    # GEMINI_API_KEY is the one Google's current docs use.
    GEMINI_API_KEY = (
        os.environ.get("GOOGLE_API_KEY") or os.environ.get("GEMINI_API_KEY") or ""
    ).strip()
    # Default chosen by the project owner. NOTE: Google's model page lists
    # `gemini-3.5-flash` as deprecated and automatically routed to
    # `gemini-3.6-flash`. It keeps working through that routing, but set
    # AI_MODEL to a current model ID when the alias is finally retired.
    AI_MODEL = os.environ.get("AI_MODEL", "gemini-3.5-flash")
    # Optional. Newer Gemini models "think" before answering and thinking tokens
    # count against the output budget. Leave empty for the model default, or set
    # minimal | low | medium | high if short answers come back truncated/slow.
    GEMINI_THINKING_LEVEL = os.environ.get("GEMINI_THINKING_LEVEL", "").strip().lower()

    # ------------------------------------------------------------ Embeddings
    # ollama (default, local) | gemini
    EMBEDDING_PROVIDER = os.environ.get("EMBEDDING_PROVIDER", "ollama").strip().lower()
    # A dedicated embedding model, NOT the chat model. Empty means "the default
    # for the chosen provider" (see rag/embeddings.py).
    EMBEDDING_MODEL = os.environ.get("EMBEDDING_MODEL", "").strip()
    EMBEDDING_DIMENSIONS = _env_int("EMBEDDING_DIMENSIONS", 768)  # Gemini only
    EMBEDDING_TIMEOUT_SECONDS = _env_float("EMBEDDING_TIMEOUT_SECONDS", 30.0)
    EMBEDDING_CACHE_SIZE = _env_int("EMBEDDING_CACHE_SIZE", 4096)  # cached vectors

    # ------------------------------------------------------------------- RAG
    RAG_CHUNK_SIZE = _env_int("RAG_CHUNK_SIZE", 700)        # max characters per chunk
    RAG_CHUNK_OVERLAP = _env_int("RAG_CHUNK_OVERLAP", 100)  # characters carried over
    RAG_TOP_K = _env_int("RAG_TOP_K", 4)                    # chunks retrieved per chat question
    RAG_INDEX_CACHE_SIZE = _env_int("RAG_INDEX_CACHE_SIZE", 64)  # resumes kept indexed
    RAG_MAX_REQUIREMENTS = 40   # job-description lines scored per analysis

    # Calibration from cosine similarity to a 0-100 "coverage" value.
    # HEURISTIC, not a law: sentence-embedding cosines rarely span 0..1. With
    # retrieval-tuned models (nomic-embed-text, gemini-embedding-001) unrelated
    # text pairs usually sit around 0.35-0.45 and a clearly matching
    # requirement/evidence pair around 0.70-0.80. Similarities at or below the
    # floor count as 0 % covered, at or above the ceiling as 100 %, linear in
    # between. Tune both against resumes you have judged by hand.
    RAG_SIMILARITY_FLOOR = _env_float("RAG_SIMILARITY_FLOOR", 0.40)
    RAG_SIMILARITY_CEILING = _env_float("RAG_SIMILARITY_CEILING", 0.75)

    # Same idea for the TF-IDF fallback (used only when embeddings are
    # unavailable). Whole-document TF-IDF cosines between a resume and a job
    # description are small numbers, so the band is much lower. Also heuristic.
    TFIDF_SIMILARITY_FLOOR = 0.02
    TFIDF_SIMILARITY_CEILING = 0.35

    # Final score = 60 % semantic match + 40 % LLM judgement when both exist.
    SEMANTIC_WEIGHT = 0.6
    LLM_WEIGHT = 0.4

    # ------------------------------------------------------- Input limits
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024  # upload size, bytes
    ALLOWED_EXTENSIONS = frozenset({"txt", "pdf", "docx"})
    MAX_RESUME_CHARS = 100_000
    MAX_JOB_DESCRIPTION_CHARS = 20_000
    MAX_MESSAGE_CHARS = 4_000
    MAX_ANSWER_CHARS = 10_000
    MAX_NAME_CHARS = 120
    MAX_EMAIL_CHARS = 254
    MAX_PHONE_CHARS = 40
    MAX_TITLE_CHARS = 150
    MAX_SHORT_FIELD_CHARS = 120     # location, employment type, company, headline
    MAX_FILENAME_CHARS = 200
    MAX_URL_CHARS = 2_000
    MAX_NOTES_CHARS = 5_000
    MAX_SEARCH_CHARS = 100
    # Resume characters placed in a single LLM prompt (keeps local models fast).
    MAX_PROMPT_RESUME_CHARS = 12_000

    # ------------------------------------------- Assessments and interviews
    # Seconds a submission may arrive after the time limit and still count
    # (network latency, a slow final click).
    ASSESSMENT_GRACE_SECONDS = _env_int("ASSESSMENT_GRACE_SECONDS", 60)
    # Upper bound for a job's `interview.question_count`.
    MAX_INTERVIEW_QUESTIONS = max(1, _env_int("MAX_INTERVIEW_QUESTIONS", 10))
    DEFAULT_INTERVIEW_QUESTIONS = min(5, MAX_INTERVIEW_QUESTIONS)

    # ------------------------------------------------------- Live job board
    # Listings fetched from open job-board APIs and cached in this process.
    LIVE_JOBS_ENABLED = _env_bool("LIVE_JOBS_ENABLED", True)
    LIVE_JOBS_SOURCES = _env_list("LIVE_JOBS_SOURCES", "remotive,arbeitnow,jobicy,himalayas,remoteok")
    LIVE_JOBS_CACHE_TTL_SECONDS = max(60, _env_int("LIVE_JOBS_CACHE_TTL_SECONDS", 1800))
    LIVE_JOBS_TIMEOUT_SECONDS = _env_float("LIVE_JOBS_TIMEOUT_SECONDS", 8.0)
    LIVE_JOBS_MAX_PER_SOURCE = max(1, _env_int("LIVE_JOBS_MAX_PER_SOURCE", 150))
    # Providers ask for an identifiable client. The site URL lets them reach us.
    LIVE_JOBS_USER_AGENT = os.environ.get(
        "LIVE_JOBS_USER_AGENT", f"HirevexaJobBoard/{APP_VERSION} (+{FRONTEND_BASE_URL})"
    )

    # ------------------------------------------------------------------ SMTP
    SMTP_HOST = os.environ.get("SMTP_HOST", "smtp.gmail.com")
    SMTP_PORT = _env_int("SMTP_PORT", 587)
    SMTP_USERNAME = os.environ.get("SMTP_USERNAME", "")
    SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "")
    SMTP_USE_TLS = _env_bool("SMTP_USE_TLS", True)
    SMTP_USE_SSL = _env_bool("SMTP_USE_SSL", False)
    SMTP_FROM_EMAIL = os.environ.get("SMTP_FROM_EMAIL", "") or SMTP_USERNAME
    SMTP_FROM_NAME = os.environ.get("SMTP_FROM_NAME", "Hirevexa")
