"""Cross-cutting behaviour: error shapes, health, CORS, rate limiting, the
database set-up and the seed script."""
import logging

import pymongo
import pytest

import db
from config import Config
from db.client import validate_uri
from db.indexes import INDEXES
from db.repositories import DuplicateError, applications, jobs, users
from security.rate_limit import RateLimiter
from tests.conftest import SAMPLE_JOB, apply, create_job, resume_upload, sign_in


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
        "database": {"ok": True},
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
SECRET_URI = "mongodb+srv://owner:Sup3rSecret@cluster0.example.mongodb.net/"


def test_every_index_is_created_once_and_idempotently(client, database):
    assert db.init_db() and db.init_db()                        # a warm start changes nothing
    for spec in INDEXES:
        info = database[spec.collection].index_information()
        assert spec.name in info, spec.name
        assert [tuple(key) for key in info[spec.name]["key"]] == spec.keys
        for option, value in spec.options.items():
            assert info[spec.name].get(option) == value, (spec.name, option)
    names = {spec.name for spec in INDEXES}
    assert {"users_email_unique", "jobs_slug_unique", "applications_token_unique", "tokens_hash_unique",
            "tokens_expiry_ttl", "applications_job_email_unique", "saved_jobs_user_kind_ref_unique",
            "applications_job_stage", "applications_candidate", "applications_created"} <= names
    assert database["auth_tokens"].index_information()["tokens_expiry_ttl"]["expireAfterSeconds"] == 0


def test_unique_indexes_hold_the_data_rules(client, database):
    users.create(name="A", email="a@example.com", password_hash="x", role="recruiter")
    with pytest.raises(DuplicateError):
        users.create(name="B", email="A@Example.com", password_hash="x", role="candidate")
    owner = users.by_email("a@example.com")
    job = jobs.create(owner["id"], "job-aaaa", {"title": "T", "description": "D",
                                              "assessment": {"questions": []}, "interview_question_count": 3})
    with pytest.raises(DuplicateError):
        jobs.create(owner["id"], "job-aaaa", {"title": "T2", "description": "D",
                                              "assessment": {"questions": []}, "interview_question_count": 3})
    fields = {"job_id": job["id"], "name": "N", "phone": "", "resume_text": "t", "resume": {}}
    applications.create(email="c@example.com", **fields)
    with pytest.raises(DuplicateError):                          # a race past the friendly check
        applications.create(email="c@example.com", **fields)
    # Recruiter-added rows, with or without an email, are not the duplicate key.
    applications.create(email="c@example.com", unique_email=False, **fields)
    applications.create(email="", **fields)
    applications.create(email="", **fields)
    assert database["applications"].count_documents({}) == 4
    stored = database["applications"].find_one({"email_lower": "c@example.com"})
    assert stored["_id"].startswith("a_") and stored["created_at"].tzinfo is not None


def test_repositories_never_hand_out_mongo_ids(client, auth):
    job = create_job(client, auth)
    apply(client, job["slug"])
    for value in (users.by_email("ada@example.com"), jobs.get(job["id"]),
                  applications.list_for_job(job["id"])[0]):
        assert "_id" not in value and value["id"]


@pytest.mark.parametrize("uri", ["", "mongodb+srv://owner:<db_password>@cluster0.example.mongodb.net/",
                                 "postgres://owner:Sup3rSecret@db.example.com/x"])
def test_unusable_connection_strings_are_refused_without_echoing_them(uri):
    with pytest.raises(db.DatabaseConfigError) as raised:
        validate_uri(uri)
    message = str(raised.value)
    assert "backend/.env" in message and "Sup3rSecret" not in message and "cluster0" not in message
    if "<db_password>" in uri:
        assert "placeholder <db_password>" in message


def test_a_malformed_connection_string_is_a_config_error_without_the_secret(monkeypatch):
    monkeypatch.setattr(Config, "MONGODB_URI", "mongodb://owner:Sup3r:Secret@cluster0.example.net/")
    db.use_client(None)
    with pytest.raises(db.DatabaseConfigError) as raised:
        db.get_db()
    assert "Sup3r" not in str(raised.value) and "not a valid MongoDB connection string" in str(raised.value)


def test_startup_stops_with_a_friendly_message_for_the_placeholder(monkeypatch, caplog):
    from app import create_app

    monkeypatch.setattr(Config, "MONGODB_URI", "mongodb+srv://owner:<db_password>@cluster0.example.mongodb.net/")
    db.use_client(None)
    with caplog.at_level(logging.CRITICAL), pytest.raises(SystemExit):
        create_app()
    assert "still contains the placeholder <db_password>" in caplog.text
    assert "cluster0" not in caplog.text and "owner" not in caplog.text


@pytest.fixture
def unreachable_database():
    """A real driver pointed at a port where nothing listens (fails in milliseconds)."""
    client = pymongo.MongoClient(
        "mongodb://127.0.0.1:9/", serverSelectionTimeoutMS=300, connectTimeoutMS=300, tz_aware=True,
    )
    db.use_client(client)
    yield
    client.close()


def test_an_unreachable_database_is_reported_not_fatal(client, unreachable_database, caplog):
    from app import create_app

    with caplog.at_level(logging.ERROR):
        assert db.init_db() is False
        create_app()                                            # the process still starts
    assert "Network Access" in caplog.text and "IP access list" in caplog.text
    health = client.get("/api/health")
    assert health.status_code == 200 and health.get_json()["database"] == {"ok": False}
    for response in (client.get("/api/public/jobs"), client.post("/api/auth/login", json={
            "email": "a@example.com", "password": "whatever1"})):
        assert response.status_code == 503 and error_of(response) == "database_unavailable"


# ---------------------------------------------------------------------- seed
def test_seed_creates_a_usable_demo_account_without_any_model(client, monkeypatch):
    import requests

    from scripts.seed import DEMO_CANDIDATE_EMAIL, DEMO_EMAIL, seed

    def no_network(*args, **kwargs):
        raise AssertionError("the seed script must not use the network")

    monkeypatch.setattr(requests.Session, "request", no_network)
    email, password = seed()
    assert email == DEMO_EMAIL and len(password) >= 8
    email, password = seed(password="chosen-password")          # running it again resets the accounts

    headers = sign_in(client, email, password)
    overview = client.get("/api/overview", headers=headers).get_json()
    assert overview["stats"] == {"open_jobs": 2, "candidates": 8, "awaiting_review": 1, "shortlisted": 1}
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

    candidate = sign_in(client, DEMO_CANDIDATE_EMAIL, password)
    profile = client.get("/api/me/profile", headers=candidate).get_json()["profile"]
    assert profile["resume"]["filename"] and profile["resume"]["quality"]["score"] > 0
    mine = client.get("/api/me/applications", headers=candidate).get_json()["applications"]
    assert len(mine) == 2 and {row["status"] for row in mine} == {"in_progress"}
    assert len(client.get("/api/me/saved-jobs", headers=candidate).get_json()["saved"]) == 2

