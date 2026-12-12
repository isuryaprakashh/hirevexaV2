"""Cross-cutting behaviour: error shapes, health, CORS, rate limiting, the
database set-up and the seed script."""
import tempfile
import threading
from pathlib import Path

import pytest
from sqlalchemy import func, select, text

import db
from config import Config
from db import Application, Job, User, session_scope
from db.engine import SCHEMA_VERSION, get_engine
from db.models import SchemaInfo
from security.rate_limit import RateLimiter
from tests.conftest import SAMPLE_JOB, apply, create_job, resume_upload


def error_of(response):
    body = response.get_json()
    assert response.is_json and set(body) == {"error"} and set(body["error"]) == {"code", "message"}
    assert isinstance(body["error"]["message"], str) and body["error"]["message"]
    return body["error"]["code"]


# -------------------------------------------------------------------- errors
def test_every_error_uses_the_contract_shape(client, auth, monkeypatch):
    assert error_of(client.get("/api/nope")) == "not_found"
    assert error_of(client.get("/")) == "not_found"                         # nothing lives outside /api
    assert error_of(client.get("/health")) == "not_found"                   # old unprefixed routes are gone
    assert error_of(client.post("/analyze-resume")) == "not_found"
    assert error_of(client.delete("/api/health")) == "method_not_allowed"
    assert error_of(client.get("/api/auth/login")) == "method_not_allowed"
    assert error_of(client.get("/api/jobs")) == "unauthorized"
    assert error_of(client.post("/api/auth/login", data="{broken", content_type="application/json")) == "validation_error"
    assert error_of(client.post("/api/jobs", json=["a list"], headers=auth)) == "validation_error"
    assert error_of(client.get("/api/jobs/j_missing", headers=auth)) == "not_found"

    job = create_job(client, auth)
    monkeypatch.setitem(client.application.config, "MAX_CONTENT_LENGTH", 200)
    too_large = client.post(
        f"/api/public/jobs/{job['slug']}/apply", data=resume_upload(name="A", email="a@example.com"),
        content_type="multipart/form-data",
    )
    assert too_large.status_code == 413 and error_of(too_large) == "payload_too_large"


def test_unexpected_errors_are_generic_and_hide_internals(client, auth, monkeypatch):
    from services.job_draft_service import job_draft_service

    def explode(*args):
        raise RuntimeError("secret internal detail at /srv/app/db.py")

    monkeypatch.setattr(job_draft_service, "draft", explode)
    response = client.post("/api/jobs/draft", json={"title": "T", "description": SAMPLE_JOB}, headers=auth)
    assert response.status_code == 500 and error_of(response) == "internal_error"
    assert response.get_json()["error"]["message"] == "Internal server error"
    assert "secret" not in response.get_data(as_text=True) and "Traceback" not in response.get_data(as_text=True)


# ------------------------------------------------------------ health and CORS
def test_health_reports_the_configured_engines(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.get_json() == {
        "status": "ok",
        "llm": {"provider": "ollama", "model": Config.OLLAMA_MODEL},
        "embeddings": {"provider": "ollama", "model": "nomic-embed-text"},
    }


def test_cors_allows_only_configured_origins_and_the_authorization_header(client):
    origin = Config.CORS_ORIGINS[0]
    allowed = client.get("/api/health", headers={"Origin": origin})
    assert allowed.headers.get("Access-Control-Allow-Origin") == origin
    blocked = client.get("/api/health", headers={"Origin": "https://evil.example"})
    assert "Access-Control-Allow-Origin" not in blocked.headers
    preflight = client.options("/api/jobs", headers={
        "Origin": origin, "Access-Control-Request-Method": "PATCH",
        "Access-Control-Request-Headers": "authorization, content-type",
    })
    assert preflight.status_code == 200
    assert "authorization" in preflight.headers["Access-Control-Allow-Headers"].lower()
    assert "PATCH" in preflight.headers["Access-Control-Allow-Methods"]


def test_safe_defaults():
    assert Config.DEBUG is False or Config.HOST == "127.0.0.1"
    assert Config.AUTH_TOKEN_TTL_DAYS == 7 and Config.MIN_PASSWORD_CHARS == 8


# -------------------------------------------------------------- rate limiter
def test_rate_limiter_sliding_window():
    now = [0.0]
    limiter = RateLimiter(window_seconds=60, clock=lambda: now[0])
    assert [limiter.check("login", "1.1.1.1", 3) for _ in range(3)] == [0, 0, 0]
    assert limiter.check("login", "1.1.1.1", 3) == 60
    assert limiter.check("login", "2.2.2.2", 3) == 0            # per client
    assert limiter.check("apply", "1.1.1.1", 3) == 0            # per bucket
    now[0] = 45.2
    assert limiter.check("login", "1.1.1.1", 3) == 15           # seconds until the oldest hit expires
    now[0] = 60.0
    assert limiter.check("login", "1.1.1.1", 3) == 0
    limiter.reset()
    assert limiter.check("login", "1.1.1.1", 1) == 0


def test_login_and_register_are_rate_limited_per_ip(client, monkeypatch):
    monkeypatch.setattr(Config, "RATE_LIMIT_AUTH_PER_MINUTE", 3)
    credentials = {"email": "nobody@example.com", "password": "wrong horse"}
    statuses = [client.post("/api/auth/login", json=credentials).status_code for _ in range(4)]
    assert statuses == [401, 401, 401, 429]
    limited = client.post("/api/auth/register", json={})        # same bucket as login
    assert limited.status_code == 429 and error_of(limited) == "rate_limited"
    assert 1 <= int(limited.headers["Retry-After"]) <= 60
    elsewhere = client.post("/api/auth/login", json=credentials, environ_base={"REMOTE_ADDR": "10.9.9.9"})
    assert elsewhere.status_code == 401
    monkeypatch.setattr(Config, "RATE_LIMIT_ENABLED", False)
    assert client.post("/api/auth/login", json=credentials).status_code == 401


def test_public_write_routes_and_resume_match_are_rate_limited(client, auth, monkeypatch):
    job = create_job(client, auth)
    token = apply(client, job["slug"])
    monkeypatch.setattr(Config, "RATE_LIMIT_PUBLIC_WRITE_PER_MINUTE", 1)
    monkeypatch.setattr(Config, "RATE_LIMIT_RESUME_MATCH_PER_MINUTE", 1)
    from security.rate_limit import limiter
    limiter.reset()
    writes = [
        lambda: client.post(f"/api/public/applications/{token}/interview/start"),
        lambda: client.post(f"/api/public/applications/{token}/interview/answer", json={"answer": "x"}),
        lambda: client.post(f"/api/public/applications/{token}/assessment", json={"answers": []}),
        lambda: client.post(f"/api/public/jobs/{job['slug']}/apply", data={}, content_type="multipart/form-data"),
    ]
    assert writes[0]().status_code == 409                       # the one allowed request (interview locked)
    for write in writes:
        assert write().status_code == 429
    assert client.get(f"/api/public/applications/{token}").status_code == 200     # reads are not limited

    def match():
        return client.post("/api/public/resume-match", data=resume_upload(description=SAMPLE_JOB),
                           content_type="multipart/form-data")

    assert match().status_code == 200
    second = match()
    assert second.status_code == 429 and "Retry-After" in second.headers


# ------------------------------------------------------------------ database
@pytest.fixture
def database_file():
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as directory:
        yield Path(directory) / "data" / "test.db"


@pytest.fixture
def file_database(database_file):
    engine = db.configure(f"sqlite:///{database_file.as_posix()}")
    db.init_db()
    yield engine
    db.configure("sqlite://")                                   # releases the file before it is removed


def test_sqlite_runs_in_wal_mode_with_foreign_keys(file_database, database_file):
    assert database_file.exists()                               # the directory is created on demand
    with file_database.connect() as connection:
        assert connection.execute(text("PRAGMA journal_mode")).scalar() == "wal"
        assert connection.execute(text("PRAGMA foreign_keys")).scalar() == 1
        indexes = {row[1] for table in ("users", "auth_tokens", "jobs", "applications")
                   for row in connection.execute(text(f"PRAGMA index_list({table})"))}
    assert {"ix_jobs_slug", "ix_applications_token", "ix_applications_job_id", "ix_auth_tokens_token_hash",
            "ix_users_email", "ix_jobs_user_id"} <= indexes


def test_schema_version_is_recorded_and_checked(file_database):
    with session_scope() as session:
        assert session.scalars(select(SchemaInfo)).one().version == SCHEMA_VERSION
    db.init_db()                                                # idempotent
    with session_scope() as session:
        session.scalars(select(SchemaInfo)).one().version = SCHEMA_VERSION + 1
    with pytest.raises(RuntimeError, match="schema version"):
        db.init_db()


def test_concurrent_writers_do_not_fail(file_database):
    """Request threads and background workers write at the same time."""
    with session_scope() as session:
        user = User(name="A", email="a@example.com", password_hash="x")
        session.add(user)
        session.flush()
        job = Job(user_id=user.id, slug="job-aaaa", title="T", description="D",
                  assessment={"time_limit_minutes": 20, "questions": []}, interview_question_count=3)
        session.add(job)
        session.flush()
        job_id = job.id
    errors = []

    def worker(number):
        try:
            for index in range(15):
                with session_scope() as session:
                    session.scalar(select(func.count()).select_from(Application))   # read, then write
                    session.add(Application(job_id=job_id, name=f"{number}-{index}", resume_text="text"))
        except Exception as error:   # collected for the assertion below
            errors.append(error)

    threads = [threading.Thread(target=worker, args=(number,)) for number in range(8)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert errors == []
    with session_scope() as session:
        assert session.scalar(select(func.count()).select_from(Application)) == 120


def test_engine_is_reused_and_sessions_roll_back_on_error(client):
    assert get_engine() is get_engine()
    with pytest.raises(RuntimeError):
        with session_scope() as session:
            session.add(User(name="A", email="rollback@example.com", password_hash="x"))
            session.flush()
            raise RuntimeError("abort")
    with session_scope() as session:
        assert session.scalar(select(func.count()).select_from(User)) == 0


# ---------------------------------------------------------------------- seed
def test_seed_creates_a_usable_demo_account_without_any_model(client, monkeypatch):
    import requests

    from scripts.seed import DEMO_EMAIL, seed

    def no_network(*args, **kwargs):
        raise AssertionError("the seed script must not use the network")

    monkeypatch.setattr(requests.Session, "request", no_network)
    email, password = seed()
    assert email == DEMO_EMAIL and len(password) >= 8
    email, password = seed(password="chosen-password")          # running it again resets the account

    login = client.post("/api/auth/login", json={"email": email, "password": password})
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.get_json()['token']}"}
    overview = client.get("/api/overview", headers=headers).get_json()
    assert overview["stats"] == {"open_jobs": 2, "candidates": 6, "awaiting_review": 1, "shortlisted": 1}
    assert len(overview["jobs"]) == 3
    stages = {row["stage"] for row in overview["recent_applications"]}
    assert stages == {"applied", "assessed", "interviewed", "shortlisted", "rejected"}
    assert all(row["analysis_status"] == "done" and row["scores"]["resume"] is not None
               for row in overview["recent_applications"])
    shortlisted = next(row for row in overview["recent_applications"] if row["stage"] == "shortlisted")
    card = client.get(f"/api/applications/{shortlisted['id']}", headers=headers).get_json()["application"]
    assert card["assessment"]["score"] is not None and card["interview"]["status"] == "completed"
    assert all(score is not None for score in card["scores"].values())
    assert len(client.get("/api/public/jobs").get_json()["jobs"]) == 2
