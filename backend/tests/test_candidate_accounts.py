"""Roles, candidate accounts, linking applications and the /api/me routes."""
import json

import pytest

from config import Config
from tests.conftest import (
    SAMPLE_JOB, SAMPLE_RESUME, apply, bearer, create_job, register, resume_upload, sign_in,
)

PROFILE_FIELDS = {"name", "email", "phone", "headline", "location", "resume"}
MY_APPLICATION_FIELDS = {"token", "job", "applied_at", "status", "steps"}
SAVED_FIELDS = {"id", "kind", "ref", "title", "company", "location", "url", "saved_at"}
RECRUITER_ROUTES = [
    ("get", "/api/overview"), ("get", "/api/jobs"), ("post", "/api/jobs"), ("post", "/api/jobs/draft"),
    ("get", "/api/jobs/j_1"), ("patch", "/api/jobs/j_1"), ("delete", "/api/jobs/j_1"),
    ("get", "/api/jobs/j_1/applications"), ("post", "/api/jobs/j_1/applications"),
    ("get", "/api/applications/a_1"), ("patch", "/api/applications/a_1"),
    ("delete", "/api/applications/a_1"), ("post", "/api/applications/a_1/ask"),
]
CANDIDATE_ROUTES = [
    ("get", "/api/me/profile"), ("patch", "/api/me/profile"), ("put", "/api/me/resume"),
    ("delete", "/api/me/resume"), ("get", "/api/me/applications"), ("get", "/api/me/saved-jobs"),
    ("post", "/api/me/saved-jobs"), ("delete", "/api/me/saved-jobs/s_1"), ("post", "/api/me/resume-match"),
]
ADMIN_ROUTES = [
    ("get", "/api/admin/overview"), ("get", "/api/admin/users"), ("patch", "/api/admin/users/u_1"),
    ("get", "/api/admin/jobs"), ("patch", "/api/admin/jobs/j_1"),
]


def error_code(response):
    return response.get_json()["error"]["code"]


def put_resume(client, headers, text=SAMPLE_RESUME, filename="Jane Doe CV.txt"):
    return client.put(
        "/api/me/resume", data=resume_upload(text=text, filename=filename),
        content_type="multipart/form-data", headers=headers,
    )


def only_application(client, auth, job):
    rows = client.get(f"/api/jobs/{job['id']}/applications", headers=auth).get_json()["applications"]
    assert len(rows) == 1
    return client.get(f"/api/applications/{rows[0]['id']}", headers=auth).get_json()["application"]


def apply_signed_in(client, slug, headers, **form):
    data = resume_upload(**form) if form.pop("with_file", False) else form
    return client.post(f"/api/public/jobs/{slug}/apply", data=data, content_type="multipart/form-data",
                       headers=headers)


def my_applications(client, headers):
    return client.get("/api/me/applications", headers=headers).get_json()["applications"]


# --------------------------------------------------------------------- roles
def test_register_with_a_role(client):
    response = client.post("/api/auth/register", json={
        "name": "Jane Doe", "email": "jane@example.com", "password": "correct horse", "role": "candidate",
        "company": "ignored for candidates",
    })
    user = response.get_json()["user"]
    assert response.status_code == 201 and user["role"] == "candidate" and user["company"] == ""
    for role in ("admin", "superuser", 5):
        refused = client.post("/api/auth/register", json={
            "name": "M", "email": "m@example.com", "password": "correct horse", "role": role,
        })
        assert refused.status_code == 400 and error_code(refused) == "validation_error"


def test_every_role_is_kept_to_its_own_routes(client, auth, candidate, admin):
    by_role = {"recruiter": auth, "candidate": candidate, "admin": admin}
    owners = {"recruiter": RECRUITER_ROUTES, "candidate": CANDIDATE_ROUTES, "admin": ADMIN_ROUTES}
    for role, headers in by_role.items():
        for owner, routes in owners.items():
            if owner == role:
                continue
            for method, path in routes:
                response = getattr(client, method)(path, headers=headers)
                assert response.status_code == 403, (role, method, path)
                assert error_code(response) == "forbidden"
    for method, path in CANDIDATE_ROUTES + ADMIN_ROUTES:
        response = getattr(client, method)(path)
        assert response.status_code == 401 and error_code(response) == "unauthorized", path
    for headers in by_role.values():                               # shared routes work for everybody
        assert client.get("/api/auth/me", headers=headers).status_code == 200


def test_disabled_accounts_cannot_sign_in_or_use_a_session(client, candidate, admin, database):
    user_id = client.get("/api/auth/me", headers=candidate).get_json()["user"]["id"]
    second = sign_in(client, "jane.doe@example.com")
    disabled = client.patch(f"/api/admin/users/{user_id}", json={"disabled": True}, headers=admin)
    assert disabled.status_code == 200 and disabled.get_json()["user"]["disabled"] is True
    # Disabling revoked every session of the account.
    assert database["auth_tokens"].count_documents({"user_id": user_id}) == 0
    for headers in (candidate, second):
        assert client.get("/api/me/profile", headers=headers).status_code == 401
    login = client.post("/api/auth/login", json={"email": "jane.doe@example.com", "password": "correct horse"})
    assert login.status_code == 403 and error_code(login) == "account_disabled"
    wrong = client.post("/api/auth/login", json={"email": "jane.doe@example.com", "password": "wrong horse"})
    assert wrong.status_code == 401 and error_code(wrong) == "invalid_credentials"   # nothing revealed

    # A session that still exists (issued just before the flag was set) is refused too.
    client.patch(f"/api/admin/users/{user_id}", json={"disabled": False}, headers=admin)
    live = sign_in(client, "jane.doe@example.com")
    database["users"].update_one({"_id": user_id}, {"$set": {"disabled": True}})
    for path in ("/api/me/profile", "/api/auth/me"):
        response = client.get(path, headers=live)
        assert response.status_code == 403 and error_code(response) == "account_disabled"


# ------------------------------------------------------------------- linking
def test_anonymous_applications_are_never_attached_by_email(client, auth):
    """Without email verification, matching by address would expose other people's applications."""
    job = create_job(client, auth)
    other_job = create_job(client, auth, title="Analytics Engineer")
    apply(client, job["slug"], email="Jane.Doe@Example.com")
    headers = register(client, email="jane.doe@example.com", name="Jane Doe", company="", role="candidate")
    assert my_applications(client, headers) == []

    apply(client, other_job["slug"], email="jane.doe@example.com")    # anonymously, after registering
    again = sign_in(client, "jane.doe@example.com")
    assert my_applications(client, again) == []
    # A recruiter with a matching email never gets candidate applications.
    assert client.get("/api/me/applications", headers=auth).status_code == 403


def test_a_signed_in_candidate_applies_with_the_saved_resume_and_profile(client, auth, candidate, mailer):
    job = create_job(client, auth)
    no_resume = apply_signed_in(client, job["slug"], candidate)
    assert no_resume.status_code == 400 and "resume" in no_resume.get_json()["error"]["message"]

    put_resume(client, candidate)
    client.patch("/api/me/profile", json={"phone": "+1 555 0100"}, headers=candidate)
    response = apply_signed_in(client, job["slug"], candidate)
    assert response.status_code == 201 and set(response.get_json()) == {"token"}
    token = response.get_json()["token"]
    assert [row["token"] for row in my_applications(client, candidate)] == [token]
    detail = only_application(client, auth, job)
    assert (detail["name"], detail["email"], detail["phone"]) == ("Jane Doe", "jane.doe@example.com", "+1 555 0100")
    assert "Kafka" in detail["resume"]["text"] and detail["analysis_status"] == "done"
    assert mailer.sent and mailer.sent[-1][0] == "jane.doe@example.com"

    # The same account cannot apply twice, even under another address.
    twice = apply_signed_in(client, job["slug"], candidate, name="Jane", email="other@example.com", with_file=True)
    assert twice.status_code == 409 and error_code(twice) == "already_applied"


def test_form_values_and_an_uploaded_file_win_over_the_profile(client, auth, candidate):
    job = create_job(client, auth)
    put_resume(client, candidate)
    response = apply_signed_in(
        client, job["slug"], candidate, name="J. Doe", email="work@example.com", with_file=True,
        text=SAMPLE_RESUME.replace("Kafka", "Pulsar"),
    )
    assert response.status_code == 201
    detail = only_application(client, auth, job)
    assert (detail["name"], detail["email"]) == ("J. Doe", "work@example.com") and "Pulsar" in detail["resume"]["text"]
    assert len(my_applications(client, candidate)) == 1               # still linked to the account


def test_other_tokens_on_the_public_apply_route_mean_anonymous(client, auth):
    job = create_job(client, auth)
    for headers in (auth, bearer("not-a-token")):
        response = apply_signed_in(client, job["slug"], headers)       # no name, email or file
        assert response.status_code == 400 and error_code(response) == "validation_error"
    assert apply_signed_in(client, job["slug"], auth, name="R", email="r@example.com", with_file=True).status_code == 201


# ------------------------------------------------------------------- profile
def test_profile_read_update_and_validation(client, candidate):
    profile = client.get("/api/me/profile", headers=candidate).get_json()["profile"]
    assert profile == {"name": "Jane Doe", "email": "jane.doe@example.com", "phone": None, "headline": None,
                       "location": None, "resume": None}
    updated = client.patch("/api/me/profile", headers=candidate, json={
        "name": "  Jane   Q. Doe ", "phone": "+1 555 0134", "headline": "Data Engineer", "location": "Remote",
        "email": "ignored@example.com", "role": "admin",
    }).get_json()["profile"]
    assert updated == {"name": "Jane Q. Doe", "email": "jane.doe@example.com", "phone": "+1 555 0134",
                       "headline": "Data Engineer", "location": "Remote", "resume": None}
    assert client.get("/api/auth/me", headers=candidate).get_json()["user"]["role"] == "candidate"
    cleared = client.patch("/api/me/profile", json={"headline": "", "location": None}, headers=candidate)
    assert cleared.get_json()["profile"]["headline"] is None and cleared.get_json()["profile"]["location"] is None
    for bad in ({"name": ""}, {"name": "x" * 121}, {"phone": "1" * 41}, {"headline": 5}, {"location": "x" * 121}):
        response = client.patch("/api/me/profile", json=bad, headers=candidate)
        assert response.status_code == 400 and error_code(response) == "validation_error", bad
    assert client.patch("/api/me/profile", data="nope", headers=candidate).status_code == 400


def test_saving_and_deleting_the_resume_recomputes_quality(client, candidate, database):
    response = put_resume(client, candidate, filename="../../uploads/Jane Doe CV.txt")
    profile = response.get_json()["profile"]
    assert response.status_code == 200 and set(profile) == PROFILE_FIELDS
    resume = profile["resume"]
    assert set(resume) == {"filename", "updated_at", "skills", "years_experience", "quality"}
    assert resume["filename"] == "Jane Doe CV.txt" and "kafka" in resume["skills"] and resume["years_experience"]
    assert set(resume["quality"]) == {"score", "grade", "word_count", "checks", "suggestions", "ai_rewrite"}
    assert "text" not in resume                                        # the text is stored, not echoed
    assert "Kafka" in database["users"].find_one({"role": "candidate"})["resume"]["text"]

    worse = put_resume(client, candidate, text="Jane Doe\njane@example.com\n\nI did some data work for a while.")
    assert worse.get_json()["profile"]["resume"]["quality"]["score"] < resume["quality"]["score"]
    assert client.get("/api/me/profile", headers=candidate).get_json()["profile"]["resume"] == \
        worse.get_json()["profile"]["resume"]
    for bad in (resume_upload(filename="cv.exe"), resume_upload(text="tiny"), {}):
        rejected = client.put("/api/me/resume", data=bad, content_type="multipart/form-data", headers=candidate)
        assert rejected.status_code == 400
    deleted = client.delete("/api/me/resume", headers=candidate)
    assert deleted.status_code == 200 and deleted.get_json()["profile"]["resume"] is None
    assert database["users"].find_one({"role": "candidate"})["resume"] is None


# -------------------------------------------------------------- applications
def test_my_application_status_follows_the_journey_and_the_decision(client, auth, candidate):
    job = create_job(client, auth)
    quick = create_job(client, auth, title="Quick role", assessment=None, interview={"question_count": 1})
    put_resume(client, candidate)
    token = apply_signed_in(client, job["slug"], candidate).get_json()["token"]
    quick_token = apply_signed_in(client, quick["slug"], candidate).get_json()["token"]

    def status_of(row_token):
        rows = {row["token"]: row for row in my_applications(client, candidate)}
        return rows[row_token]

    row = status_of(token)
    assert set(row) == MY_APPLICATION_FIELDS and row["status"] == "in_progress"
    assert row["job"] == {"title": "Data Engineer", "company": "Northwind", "slug": job["slug"]}
    assert row["steps"] == {"application": "done", "assessment": "todo", "interview": "locked"}
    assert status_of(quick_token)["steps"]["assessment"] == "skipped"

    client.post(f"/api/public/applications/{quick_token}/interview/start")
    client.post(f"/api/public/applications/{quick_token}/interview/answer", json={"answer": "Done."})
    assert status_of(quick_token)["status"] == "under_review"         # every step done or skipped

    application_id = client.get(f"/api/jobs/{job['id']}/applications", headers=auth).get_json()["applications"][0]["id"]
    for stage, expected in (("shortlisted", "shortlisted"), ("rejected", "not_selected"), ("hired", "hired"),
                            ("interviewed", "in_progress")):
        client.patch(f"/api/applications/{application_id}", json={"stage": stage}, headers=auth)
        assert status_of(token)["status"] == expected, stage
    rows = my_applications(client, candidate)
    assert [row["token"] for row in rows] == [quick_token, token]     # newest first

    client.delete(f"/api/jobs/{quick['id']}", headers=auth)            # a deleted job disappears
    assert [row["token"] for row in my_applications(client, candidate)] == [token]


# ---------------------------------------------------------------- saved jobs
def test_saved_jobs_are_idempotent_and_private(client, candidate):
    payload = {"kind": "live", "ref": "remotive:2086540", "title": "Inside Sales", "company": "Credit Wellness",
               "location": "Worldwide", "url": "https://remotive.com/remote-jobs/sales/inside-sales-2086540"}
    first = client.post("/api/me/saved-jobs", json=payload, headers=candidate)
    assert first.status_code == 201 and set(first.get_json()["saved"]) == SAVED_FIELDS
    saved = first.get_json()["saved"]
    assert saved["id"].startswith("s_") and saved["ref"] == "remotive:2086540" and saved["kind"] == "live"
    again = client.post("/api/me/saved-jobs", json={**payload, "title": "Changed"}, headers=candidate)
    assert again.status_code == 200 and again.get_json()["saved"] == saved
    hirevexa = client.post("/api/me/saved-jobs", json={"kind": "hirevexa", "ref": "data-engineer-ab12",
                                                         "title": "Data Engineer", "company": "Northwind"},
                           headers=candidate).get_json()["saved"]
    assert hirevexa["location"] is None and hirevexa["url"] is None
    listed = client.get("/api/me/saved-jobs", headers=candidate).get_json()["saved"]
    assert [row["id"] for row in listed] == [hirevexa["id"], saved["id"]]

    other = register(client, email="other@example.com", name="Other", company="", role="candidate")
    assert client.get("/api/me/saved-jobs", headers=other).get_json() == {"saved": []}
    stolen = client.delete(f"/api/me/saved-jobs/{saved['id']}", headers=other)
    assert stolen.status_code == 404 and error_code(stolen) == "not_found"
    assert client.delete(f"/api/me/saved-jobs/{saved['id']}", headers=candidate).get_json() == {"ok": True}
    assert len(client.get("/api/me/saved-jobs", headers=candidate).get_json()["saved"]) == 1

    for bad in ({**payload, "kind": "other"}, {**payload, "ref": ""}, {**payload, "title": ""},
                {**payload, "url": "javascript:alert(1)"}, {**payload, "ref": "x" * 201}):
        response = client.post("/api/me/saved-jobs", json=bad, headers=candidate)
        assert response.status_code == 400 and error_code(response) == "validation_error", bad


# -------------------------------------------------------------- resume match
def test_resume_match_uses_the_saved_resume(client, auth, candidate, monkeypatch):
    monkeypatch.setattr(Config, "RATE_LIMIT_ENABLED", False)   # the limit itself is tested elsewhere
    no_resume = client.post("/api/me/resume-match", json={"description": SAMPLE_JOB}, headers=candidate)
    assert no_resume.status_code == 409 and error_code(no_resume) == "no_resume"
    put_resume(client, candidate)
    match = client.post("/api/me/resume-match", json={"description": SAMPLE_JOB}, headers=candidate)
    body = match.get_json()
    assert match.status_code == 200
    assert set(body) == {"score", "summary", "matched_skills", "missing_skills", "evidence", "semantic_method"}
    assert "python" in body["matched_skills"] and "terraform" in body["missing_skills"]
    job = create_job(client, auth)
    by_slug = client.post("/api/me/resume-match", json={"job_slug": job["slug"]}, headers=candidate).get_json()
    assert [item["requirement"] for item in by_slug["evidence"]] == job["requirements"]
    for bad, status in (({}, 400), ({"description": SAMPLE_JOB, "job_slug": "x"}, 400),
                        ({"job_slug": "missing"}, 404), ({"live_job_id": "remotive:0"}, 404)):
        assert client.post("/api/me/resume-match", json=bad, headers=candidate).status_code == status


# ------------------------------------------------------------------- privacy
PRIVATE_KEYS = {
    "answer_index", "guidance", "rating", "feedback", "score", "scores", "earned", "earned_points", "correct",
    "summary", "notes", "llm_score", "semantic_score", "evidence", "stage", "analysis_status", "_id",
    "resume_score", "assessment_score", "interview_score", "text", "password_hash", "turns",
}
PRIVATE_VALUES = ("RECRUITER-NOTE-SECRET", "REVIEW-NOTES-SECRET", "RATING-FEEDBACK-SECRET")


def keys_in(value):
    if isinstance(value, dict):
        return set(value) | {key for item in value.values() for key in keys_in(item)}
    if isinstance(value, list):
        return {key for item in value for key in keys_in(item)}
    return set()


def test_candidate_routes_never_reveal_recruiter_material(client, auth, candidate, llm):
    llm.json_reply = {"score": 73, "notes": "REVIEW-NOTES-SECRET", "skills": [], "earned": 2, "rating": 9,
                      "feedback": "RATING-FEEDBACK-SECRET"}
    job = create_job(client, auth, interview={"question_count": 1})
    put_resume(client, candidate)
    token = apply_signed_in(client, job["slug"], candidate).get_json()["token"]
    client.post(f"/api/public/applications/{token}/assessment", json={"answers": [{"question_id": "q1", "response": 2}]})
    client.post(f"/api/public/applications/{token}/interview/start")
    client.post(f"/api/public/applications/{token}/interview/answer", json={"answer": "An answer."})
    application_id = client.get(f"/api/jobs/{job['id']}/applications", headers=auth).get_json()["applications"][0]["id"]
    client.patch(f"/api/applications/{application_id}", json={"notes": "RECRUITER-NOTE-SECRET"}, headers=auth)
    client.post("/api/me/saved-jobs", json={"kind": "hirevexa", "ref": job["slug"], "title": "T", "company": "C"},
                headers=candidate)

    responses = [
        client.get("/api/me/applications", headers=candidate),
        client.get("/api/me/saved-jobs", headers=candidate),
        client.get("/api/auth/me", headers=candidate),
        client.post("/api/me/saved-jobs", json={"kind": "live", "ref": "x:1", "title": "T"}, headers=candidate),
    ]
    assert all(response.status_code in (200, 201) for response in responses)
    for response in responses:
        body = response.get_json()
        leaked = keys_in(body) & PRIVATE_KEYS
        assert not leaked, (response.request.path, leaked)
        text = json.dumps(body)
        assert not any(secret in text for secret in PRIVATE_VALUES), response.request.path
    # The profile carries the candidate's own quality report (its own "score"), nothing from the recruiter.
    for response in (client.get("/api/me/profile", headers=candidate),
                     client.patch("/api/me/profile", json={"headline": "Engineer"}, headers=candidate)):
        profile = response.get_json()["profile"]
        quality = profile["resume"].pop("quality")
        assert set(quality) >= {"score", "checks"}                      # the candidate's own report
        assert not keys_in(profile) & PRIVATE_KEYS
        assert not any(secret in json.dumps(response.get_json()) for secret in PRIVATE_VALUES)
    assert my_applications(client, candidate)[0]["status"] == "under_review"


@pytest.mark.parametrize("role", ["candidate", "recruiter"])
def test_user_view_has_role_and_created_at_but_no_internals(client, role):
    headers = register(client, email=f"{role}@example.com", role=role)
    user = client.get("/api/auth/me", headers=headers).get_json()["user"]
    assert set(user) == {"id", "name", "email", "company", "role", "created_at"} and user["role"] == role
