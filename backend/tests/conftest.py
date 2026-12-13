"""Shared fakes and fixtures. No test talks to Ollama, Gemini, SMTP, a job
board or the owner's database: everything external is faked and the database
is a fresh in-memory ``mongomock`` client per test.

Set ``TEST_MONGODB_URI`` (e.g. ``mongodb://127.0.0.1:27017``) to run the same
tests against a real MongoDB server instead; each test then gets its own
throw-away database, dropped afterwards.
"""
from __future__ import annotations

import hashlib
import io
import os
import re
import secrets

# Before anything imports `config`: never touch the owner's database or create
# their admin account. Values set here win over backend/.env.
os.environ["MONGODB_URI"] = "mongodb://never-contacted.invalid:27017"
os.environ["MONGODB_DB"] = "hirevexa_test"
os.environ["ADMIN_EMAIL"] = ""
os.environ["ADMIN_PASSWORD"] = ""

import mongomock  # noqa: E402
import pymongo  # noqa: E402
import pytest  # noqa: E402

import db  # noqa: E402
from config import Config  # noqa: E402

REAL_MONGODB_URI = os.environ.get("TEST_MONGODB_URI", "").strip()
_real_client = (
    pymongo.MongoClient(REAL_MONGODB_URI, tz_aware=True, serverSelectionTimeoutMS=3000)
    if REAL_MONGODB_URI else None
)


def fresh_database() -> tuple[object, str]:
    """A new, empty database: ``(client, database name)``."""
    if _real_client is not None:
        return _real_client, f"hirevexa_test_{secrets.token_hex(6)}"
    return mongomock.MongoClient(tz_aware=True), "hirevexa_test"


# Importing the app (which tests do lazily) connects at once: give it a fake.
db.use_client(*fresh_database())

from rag.embeddings import EmbeddingError  # noqa: E402
from rag.pipeline import RagPipeline  # noqa: E402
from services.llm_service import LLMError  # noqa: E402

SAMPLE_RESUME = """JANE Q. DOE | Senior Data Engineer
San Francisco, CA 94105 | (415) 555-0134 | Jane.Doe@Example.com
linkedin.com/in/janedoe | https://github.com/janedoe | janedoe.dev

PROFESSIONAL SUMMARY
Data engineer with 7+ years of experience building reliable data pipelines.

WORK HISTORY
Acme Corp - Senior Engineer    Jan 2019 - Present
- Built streaming pipelines with Python, Kafka and Kubernetes.
- Led a team of four engineers and mentored juniors.
Beta LLC - Engineer    03/2016 - Dec 2018
- Developed REST APIs with Flask and PostgreSQL on AWS.

EDUCATION
B.Tech in Computer Science, IIT Madras    2011 - 2015

Skills: Python, SQL, Docker, K8s, Go, R

CERTIFICATIONS
AWS Certified Solutions Architect (2020)
"""

SAMPLE_JOB = """Requirements:
- 5+ years building data pipelines with Python
- Experience with Kafka and Kubernetes
- Strong SQL and PostgreSQL knowledge
- Terraform experience is a plus
"""


class FakeEmbedder:
    """Deterministic bag-of-words embedder: shared words -> higher cosine."""

    name = "fake:bow"
    dimensions = 256

    def __init__(self):
        self.document_calls: list[list[str]] = []
        self.query_calls: list[list[str]] = []
        self.fail = False

    def _vector(self, text: str) -> list[float]:
        vector = [0.0] * self.dimensions
        for token in re.findall(r"[a-z0-9+#]+", text.lower()):
            digest = hashlib.md5(token.encode()).digest()
            vector[int.from_bytes(digest[:2], "big") % self.dimensions] += 1.0
        return vector

    def embed_documents(self, texts):
        if self.fail:
            raise EmbeddingError("fake embedder is down")
        self.document_calls.append(list(texts))
        return [self._vector(text) for text in texts]

    def embed_queries(self, texts):
        if self.fail:
            raise EmbeddingError("fake embedder is down")
        self.query_calls.append(list(texts))
        return [self._vector(text) for text in texts]


class FakeLLM:
    """Stands in for LLMService. Set ``fail`` to simulate no reachable engine."""

    gemini_enabled = False

    def __init__(self, text="What is your favourite project?", json_reply=None):
        self.text = text
        self.json_reply = json_reply if json_reply is not None else {
            "score": 80, "notes": "Solid fit.", "skills": ["Python", "Kafka"],
            "rating": 7, "feedback": "Clear answer.", "earned": 2,
        }
        self.fail = False
        self.fail_json = False
        self.calls: list[dict] = []

    def generate_text(self, prompt, system=None, max_tokens=None):
        self.calls.append({"kind": "text", "prompt": prompt, "system": system})
        if self.fail:
            raise LLMError("fake llm is down")
        return self.text

    def generate_json(self, prompt, system=None, max_tokens=None):
        self.calls.append({"kind": "json", "prompt": prompt, "system": system})
        if self.fail or self.fail_json:
            raise LLMError("fake llm is down")
        return dict(self.json_reply)


class FakeMailer:
    def __init__(self):
        self.sent: list[tuple[str, str, str]] = []

    def send_email_with_status(self, to_email, subject, body):
        self.sent.append((to_email, subject, body))
        return {"sent": True, "message": "Email sent successfully"}


@pytest.fixture
def embedder():
    return FakeEmbedder()


@pytest.fixture
def pipeline(embedder):
    return RagPipeline(embedder, index_cache_size=4)


@pytest.fixture
def llm():
    return FakeLLM()


@pytest.fixture
def mailer():
    return FakeMailer()


# --------------------------------------------------------------- application
SAMPLE_ASSESSMENT = {
    "time_limit_minutes": 20,
    "questions": [
        {"type": "mcq", "prompt": "Which type is immutable?", "options": ["list", "dict", "tuple", "set"],
         "answer_index": 2, "skill": "Python", "points": 1},
        {"type": "mcq", "prompt": "Which clause filters groups?", "options": ["WHERE", "HAVING", "ORDER BY", "LIMIT"],
         "answer_index": 1, "skill": "SQL", "points": 1},
        {"type": "short", "prompt": "Describe a pipeline you built.", "guidance": "Concrete, with trade-offs.",
         "skill": "Data engineering", "points": 3},
    ],
}


@pytest.fixture
def database():
    """A fresh, empty database installed as the app's database for one test."""
    client, name = fresh_database()
    db.use_client(client, name)
    yield client[name]
    if client is _real_client:
        client.drop_database(name)


@pytest.fixture
def client(monkeypatch, database, llm, pipeline, mailer):
    """Flask test client on a fresh database with every AI engine, the mailer
    and the job feeds faked, and background work run inline."""
    from app import app
    from jobboard import board as board_module
    from jobboard.board import LiveJobBoard
    from jobboard.cache import FeedCache
    from security.rate_limit import limiter
    from services import application_service
    from services.assessment_service import assessment_service
    from services.background import background
    from services.chat_service import chat_service
    from services.interview_service import interview_service
    from services.job_draft_service import job_draft_service
    from services.llm_service import llm_service
    from services.scoring import scoring_service

    for service in (scoring_service, chat_service, interview_service, assessment_service, job_draft_service):
        monkeypatch.setattr(service, "llm", llm)
    for service in (scoring_service, chat_service):
        monkeypatch.setattr(service, "pipeline", pipeline)
    monkeypatch.setattr(application_service, "email_service", mailer)
    monkeypatch.setattr(llm_service, "reachable", lambda timeout=1.5: not llm.fail)
    monkeypatch.setattr(background, "inline", True)
    # Calibration that suits the bag-of-words fake embedder.
    monkeypatch.setattr(Config, "RAG_SIMILARITY_FLOOR", 0.05)
    monkeypatch.setattr(Config, "RAG_SIMILARITY_CEILING", 0.45)
    limiter.reset()
    board_module.set_board(LiveJobBoard(FeedCache([], 1800, 100)))   # no providers: no network
    yield app.test_client()
    board_module.set_board(None)


PASSWORD = "correct horse"


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def register(client, email="ada@example.com", name="Ada Recruiter", company="Northwind", role=None):
    """Create an account (a recruiter unless ``role`` says otherwise); returns the Authorization headers."""
    payload = {"name": name, "email": email, "password": PASSWORD, "company": company}
    if role:
        payload["role"] = role
    response = client.post("/api/auth/register", json=payload)
    assert response.status_code == 201, response.get_json()
    return bearer(response.get_json()["token"])


def sign_in(client, email, password=PASSWORD):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.get_json()
    return bearer(response.get_json()["token"])


def make_admin(client, email="root@example.com", password=PASSWORD):
    """Create an admin the way the startup bootstrap does; returns its headers."""
    from services.account_service import ensure_admin

    ensure_admin(email, password)
    return sign_in(client, email, password)


@pytest.fixture
def auth(client):
    return register(client)


@pytest.fixture
def candidate(client):
    return register(client, email="jane.doe@example.com", name="Jane Doe", company="", role="candidate")


@pytest.fixture
def admin(client):
    return make_admin(client)


def create_job(client, headers, **overrides):
    """Create a job with explicit requirements and assessment (no drafting)."""
    payload = {
        "title": "Data Engineer", "description": SAMPLE_JOB, "location": "Remote",
        "employment_type": "Full-time",
        "requirements": ["5+ years building data pipelines with Python", "Kafka and Kubernetes"],
        "assessment": SAMPLE_ASSESSMENT, "interview": {"question_count": 2},
        **overrides,
    }
    response = client.post("/api/jobs", json=payload, headers=headers)
    assert response.status_code == 201, response.get_json()
    return response.get_json()["job"]


def resume_upload(text=SAMPLE_RESUME, filename="resume.txt", **form):
    return {"resume": (io.BytesIO(text.encode("utf-8")), filename), **form}


def apply(client, slug, email="jane.doe@example.com", name="Jane Doe", **form):
    """Apply to a job as a candidate; returns the private token."""
    response = client.post(
        f"/api/public/jobs/{slug}/apply",
        data=resume_upload(name=name, email=email, **form),
        content_type="multipart/form-data",
    )
    assert response.status_code == 201, response.get_json()
    return response.get_json()["token"]


def application_id_for(client, headers, job_id, index=0):
    return client.get(f"/api/jobs/{job_id}/applications", headers=headers).get_json()["applications"][index]["id"]
