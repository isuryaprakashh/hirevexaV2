"""Applying, background resume analysis, the scorecard, Ask AI and the overview."""
import pytest

from config import Config
from parsing.text_cleaner import clean_text
from services import application_service
from services.background import background
from services.scoring import overall_score, scoring_service
from tests.conftest import (
    SAMPLE_RESUME, application_id_for, apply, create_job, register, resume_upload,
)

SUMMARY_FIELDS = {
    "id", "job_id", "job_title", "name", "email", "stage", "analysis_status", "scores",
    "created_at", "updated_at",
}
DETAIL_FIELDS = SUMMARY_FIELDS | {"phone", "token", "notes", "resume", "assessment", "interview"}
RESUME_FIELDS = {
    "text", "summary", "years_experience", "links", "matched_skills", "missing_skills",
    "semantic_score", "llm_score", "semantic_method", "evidence",
}


def detail(client, auth, application_id):
    return client.get(f"/api/applications/{application_id}", headers=auth).get_json()["application"]


# --------------------------------------------------------------------- apply
def test_apply_returns_only_a_token_and_the_analysis_fills_the_scorecard(client, auth):
    job = create_job(client, auth)
    response = client.post(
        f"/api/public/jobs/{job['slug']}/apply",
        data=resume_upload(name="Jane  Doe", email="Jane.Doe@Example.com", phone="+1 555 0134"),
        content_type="multipart/form-data",
    )
    assert response.status_code == 201 and set(response.get_json()) == {"token"}
    token = response.get_json()["token"]
    assert token.startswith("c_") and len(token) >= 34

    summaries = client.get(f"/api/jobs/{job['id']}/applications", headers=auth).get_json()["applications"]
    assert len(summaries) == 1 and set(summaries[0]) == SUMMARY_FIELDS
    application = detail(client, auth, summaries[0]["id"])
    assert set(application) == DETAIL_FIELDS and set(application["resume"]) == RESUME_FIELDS
    assert application["name"] == "Jane Doe" and application["email"] == "jane.doe@example.com"
    assert application["phone"] == "+1 555 0134" and application["token"] == token
    assert application["job_id"] == job["id"] and application["job_title"] == "Data Engineer"
    assert application["stage"] == "applied" and application["analysis_status"] == "done"
    assert application["assessment"] is None and application["interview"] is None and application["notes"] == ""

    resume = application["resume"]
    assert resume["text"] == clean_text(SAMPLE_RESUME) and resume["summary"] == "Solid fit."
    assert resume["llm_score"] == 80 and resume["semantic_method"] == "embeddings"
    assert resume["years_experience"] and "https://github.com/janedoe" in resume["links"]
    assert all(isinstance(link, str) for link in resume["links"])
    assert "python" in resume["matched_skills"] and "terraform" in resume["missing_skills"]
    # Evidence lines up with the job's requirements, one entry each.
    assert [item["requirement"] for item in resume["evidence"]] == job["requirements"]
    assert set(resume["evidence"][0]) == {"requirement", "excerpt", "section", "similarity"}
    assert 0 <= resume["evidence"][0]["similarity"] <= 1 and resume["evidence"][0]["excerpt"]
    expected = int(resume["semantic_score"] * 0.6 + 80 * 0.4 + 0.5)
    assert application["scores"] == {"resume": expected, "assessment": None, "interview": None, "overall": expected}


def test_apply_answers_before_the_analysis_runs(client, auth, monkeypatch):
    queued = []
    monkeypatch.setattr(background, "submit", lambda task, *args: queued.append((task, args)))
    job = create_job(client, auth)
    apply(client, job["slug"])
    application_id = application_id_for(client, auth, job["id"])
    pending = detail(client, auth, application_id)
    assert pending["analysis_status"] == "pending" and pending["scores"]["resume"] is None
    assert pending["resume"]["summary"] is None and pending["resume"]["evidence"] == []
    assert pending["resume"]["years_experience"]            # the rule-based parse is immediate
    assert [task.__name__ for task, _ in queued] == ["analyze", "send_received_email"]
    for task, args in queued:
        task(*args)
    assert detail(client, auth, application_id)["analysis_status"] == "done"


def test_analysis_degrades_honestly(client, auth, llm, embedder):
    job = create_job(client, auth)
    llm.fail = True
    apply(client, job["slug"], email="a@example.com")
    embedder.fail = True
    apply(client, job["slug"], email="b@example.com")
    rows = client.get(f"/api/jobs/{job['id']}/applications", headers=auth).get_json()["applications"]
    ids = {row["email"]: row["id"] for row in rows}
    without_llm = detail(client, auth, ids["a@example.com"])
    with_tfidf = detail(client, auth, ids["b@example.com"])
    assert without_llm["analysis_status"] == "done" and without_llm["resume"]["summary"] is None
    assert without_llm["resume"]["llm_score"] is None
    assert without_llm["scores"]["resume"] == without_llm["resume"]["semantic_score"]
    assert with_tfidf["resume"]["semantic_method"] == "tfidf" and with_tfidf["resume"]["evidence"] == []
    assert with_tfidf["scores"]["resume"] is not None


def test_a_crashing_analysis_marks_the_application_failed(client, auth, monkeypatch):
    def boom(*args, **kwargs):
        raise RuntimeError("model exploded")

    monkeypatch.setattr(scoring_service, "resume_fit", boom)
    job = create_job(client, auth)
    apply(client, job["slug"])
    application = detail(client, auth, application_id_for(client, auth, job["id"]))
    assert application["analysis_status"] == "failed" and application["scores"]["overall"] is None


def test_pending_analyses_are_requeued_on_startup(client, auth, monkeypatch):
    job = create_job(client, auth)
    with monkeypatch.context() as patch:
        patch.setattr(background, "submit", lambda task, *args: None)   # "the process died"
        apply(client, job["slug"])
    application_id = application_id_for(client, auth, job["id"])
    assert detail(client, auth, application_id)["analysis_status"] == "pending"
    assert application_service.resume_pending_analyses() == 1
    assert detail(client, auth, application_id)["analysis_status"] == "done"


def test_apply_validation_and_closed_jobs(client, auth):
    job = create_job(client, auth)
    url = f"/api/public/jobs/{job['slug']}/apply"

    def post(data):
        return client.post(url, data=data, content_type="multipart/form-data")

    cases = [
        (lambda: resume_upload(email="a@example.com"), "Name"),
        (lambda: resume_upload(name="A"), "Email"),
        (lambda: resume_upload(name="A", email="nope"), "Email"),
        (lambda: {"name": "A", "email": "a@example.com"}, "resume"),
        (lambda: resume_upload(name="A", email="a@example.com", filename="resume.exe"), "Unsupported"),
        (lambda: resume_upload(name="A", email="a@example.com", text="tiny"), "sufficient text"),
        (lambda: resume_upload(name="A" * 121, email="a@example.com"), "Name"),
    ]
    for build, expected in cases:
        response = post(build())
        assert response.status_code == 400 and expected in response.get_json()["error"]["message"]
    corrupt = post(resume_upload(name="A", email="a@example.com", filename="resume.pdf"))
    assert corrupt.status_code == 400 and corrupt.get_json()["error"]["code"] == "invalid_file"

    apply(client, job["slug"], email="dup@example.com")
    again = post(resume_upload(name="A", email="DUP@example.com"))
    assert again.status_code == 409 and again.get_json()["error"]["code"] == "already_applied"

    for status in ("closed", "draft"):
        client.patch(f"/api/jobs/{job['id']}", json={"status": status}, headers=auth)
        assert client.get(f"/api/public/jobs/{job['slug']}").status_code == 404
        assert post(resume_upload(name="A", email="new@example.com")).status_code == 404
    assert post(resume_upload(name="A", email="new@example.com")).get_json()["error"]["code"] == "not_found"
    assert client.get("/api/public/jobs/no-such-job").status_code == 404


def test_candidate_gets_one_email_with_the_private_link_and_no_scores(client, auth, mailer):
    job = create_job(client, auth)
    token = apply(client, job["slug"])
    assert len(mailer.sent) == 1
    to_email, subject, body = mailer.sent[0]
    assert to_email == "jane.doe@example.com" and "Data Engineer" in subject
    assert f"{Config.FRONTEND_BASE_URL}/apply/{token}" in body and "Northwind" in body
    assert "score" not in body.lower() and "Solid fit" not in body


# ----------------------------------------------------------------- recruiter
def test_recruiter_adds_a_candidate_by_hand(client, auth, mailer):
    job = create_job(client, auth)
    url = f"/api/jobs/{job['id']}/applications"
    parsed = client.post(url, data=resume_upload(), content_type="multipart/form-data", headers=auth)
    assert parsed.status_code == 201 and set(parsed.get_json()) == {"application"}
    summary = parsed.get_json()["application"]
    assert set(summary) == SUMMARY_FIELDS
    assert summary["name"] == "Jane Q. Doe" and summary["email"] == "jane.doe@example.com"
    named = client.post(
        url, data=resume_upload(name="Given Name", email="Given@Example.com"),
        content_type="multipart/form-data", headers=auth,
    ).get_json()["application"]
    assert named["name"] == "Given Name" and named["email"] == "given@example.com"
    assert detail(client, auth, summary["id"])["analysis_status"] == "done"
    assert mailer.sent == []   # hand-added candidates are not emailed
    assert client.post(url, data={}, content_type="multipart/form-data", headers=auth).status_code == 400


def test_stage_filter_patch_and_delete(client, auth):
    job = create_job(client, auth)
    apply(client, job["slug"], email="a@example.com", name="First")
    apply(client, job["slug"], email="b@example.com", name="Second")
    first_id = next(
        row["id"] for row in
        client.get(f"/api/jobs/{job['id']}/applications", headers=auth).get_json()["applications"]
        if row["name"] == "First"
    )

    patched = client.patch(
        f"/api/applications/{first_id}", json={"stage": "shortlisted", "notes": "  Strong.  "}, headers=auth
    )
    assert patched.status_code == 200 and set(patched.get_json()["application"]) == DETAIL_FIELDS
    assert patched.get_json()["application"]["stage"] == "shortlisted"
    assert patched.get_json()["application"]["notes"] == "Strong."

    def names(query=""):
        rows = client.get(f"/api/jobs/{job['id']}/applications{query}", headers=auth).get_json()["applications"]
        return sorted(row["name"] for row in rows)

    assert names() == ["First", "Second"]
    assert names("?stage=shortlisted") == ["First"] and names("?stage=hired") == []
    assert client.get(f"/api/jobs/{job['id']}/applications?stage=bogus", headers=auth).status_code == 400
    assert client.patch(f"/api/applications/{first_id}", json={"stage": "bogus"}, headers=auth).status_code == 400
    assert client.patch(
        f"/api/applications/{first_id}", json={"notes": "x" * 5001}, headers=auth
    ).status_code == 400
    cleared = client.patch(f"/api/applications/{first_id}", json={"notes": ""}, headers=auth)
    assert cleared.get_json()["application"]["notes"] == ""

    stats = client.get(f"/api/jobs/{job['id']}", headers=auth).get_json()["job"]["stats"]
    assert stats["total"] == 2 and stats["applied"] == 1 and stats["shortlisted"] == 1

    assert client.delete(f"/api/applications/{first_id}", headers=auth).get_json() == {"ok": True}
    assert client.get(f"/api/applications/{first_id}", headers=auth).status_code == 404
    assert names() == ["Second"]


def test_ask_ai_answers_from_the_stored_resume(client, auth, llm):
    job = create_job(client, auth)
    apply(client, job["slug"])
    application_id = application_id_for(client, auth, job["id"])
    llm.text = "Yes, at Acme Corp."
    response = client.post(
        f"/api/applications/{application_id}/ask", json={"message": "Kafka experience?"}, headers=auth
    )
    body = response.get_json()
    assert response.status_code == 200 and set(body) == {"reply", "sources"}
    assert body["reply"] == "Yes, at Acme Corp." and body["sources"]
    assert all(isinstance(source, str) for source in body["sources"])
    prompt = llm.calls[-1]["prompt"]
    assert "Kafka" in prompt and "<resume>" in prompt and "<question>" in prompt

    assert client.post(f"/api/applications/{application_id}/ask", json={}, headers=auth).status_code == 400
    too_long = client.post(
        f"/api/applications/{application_id}/ask", json={"message": "x" * 4001}, headers=auth
    )
    assert too_long.status_code == 400
    llm.fail = True
    down = client.post(f"/api/applications/{application_id}/ask", json={"message": "hi"}, headers=auth)
    assert down.status_code == 503 and down.get_json()["error"]["code"] == "ai_unavailable"


# -------------------------------------------------------------------- scores
@pytest.mark.parametrize(("parts", "expected"), [
    ((None, None, None), None),
    ((91, None, None), 91),
    ((91, 80, 84), 86),             # (91*40 + 80*30 + 84*30) / 100 = 85.6
    ((90, 81, None), 86),           # (90*40 + 81*30) / 70 = 86.14
    ((None, 75, 100), 88),          # 87.5 rounds up
    ((0, 0, 0), 0),
])
def test_overall_score_is_the_weighted_mean_of_existing_parts(parts, expected):
    assert overall_score(*parts) == expected


# ------------------------------------------------------------------ overview
def test_overview(client, auth):
    empty = client.get("/api/overview", headers=auth).get_json()
    assert empty == {
        "stats": {"open_jobs": 0, "candidates": 0, "awaiting_review": 0, "shortlisted": 0},
        "recent_applications": [], "jobs": [],
    }
    open_job = create_job(client, auth)
    create_job(client, auth, title="Closed role", status="closed")
    for index in range(3):
        apply(client, open_job["slug"], email=f"c{index}@example.com", name=f"Candidate {index}")
    rows = client.get(f"/api/jobs/{open_job['id']}/applications", headers=auth).get_json()["applications"]
    ids = {row["name"]: row["id"] for row in rows}
    client.patch(f"/api/applications/{ids['Candidate 0']}", json={"stage": "shortlisted"}, headers=auth)
    client.patch(f"/api/applications/{ids['Candidate 1']}", json={"stage": "interviewed"}, headers=auth)

    other = register(client, email="other@example.com")
    apply(client, create_job(client, other)["slug"], email="elsewhere@example.com")

    overview = client.get("/api/overview", headers=auth).get_json()
    assert set(overview) == {"stats", "recent_applications", "jobs"}
    assert overview["stats"] == {"open_jobs": 1, "candidates": 3, "awaiting_review": 1, "shortlisted": 1}
    assert sorted(job["title"] for job in overview["jobs"]) == ["Closed role", "Data Engineer"]
    data_job = next(job for job in overview["jobs"] if job["title"] == "Data Engineer")
    assert data_job["stats"]["total"] == 3 and data_job["stats"]["applied"] == 1
    recent = overview["recent_applications"]
    assert sorted(row["name"] for row in recent) == ["Candidate 0", "Candidate 1", "Candidate 2"]
    assert all(set(row) == SUMMARY_FIELDS and row["job_title"] == "Data Engineer" for row in recent)
