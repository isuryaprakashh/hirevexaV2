"""The admin bootstrap, the create_admin script and the admin API."""
import json
import logging
import sys
from datetime import date, datetime, time, timedelta, timezone

import pytest

import db
from config import Config
from db.documents import utcnow
from jobboard import board as board_module
from services import account_service
from services.admin_service import series
from tests.conftest import PASSWORD, apply, create_job, make_admin, register, sign_in
from tests.test_jobboard import make_board

ADMIN_USER_FIELDS = {"id", "name", "email", "company", "role", "created_at", "disabled", "jobs_count",
                     "applications_count"}
ADMIN_JOB_FIELDS = {"id", "slug", "title", "company", "owner", "status", "applications_count", "created_at"}
PRIVATE_KEYS = {"resume", "text", "answers", "turns", "scores", "score", "notes", "token", "assessment",
                "interview", "password_hash", "feedback", "rating", "_id", "description", "requirements"}


def error_code(response):
    return response.get_json()["error"]["code"]


def keys_in(value):
    if isinstance(value, dict):
        return set(value) | {key for item in value.values() for key in keys_in(item)}
    if isinstance(value, list):
        return {key for item in value for key in keys_in(item)}
    return set()


# ----------------------------------------------------------------- bootstrap
def test_bootstrap_creates_the_admin_once_and_never_logs_the_password(client, monkeypatch, caplog):
    monkeypatch.setattr(Config, "ADMIN_EMAIL", "root@example.com")
    monkeypatch.setattr(Config, "ADMIN_PASSWORD", "boot-secret-123")
    with caplog.at_level(logging.INFO):
        account_service.bootstrap_admin()
        account_service.bootstrap_admin()                      # every restart
    assert "Admin account root@example.com created" in caplog.text
    assert "already exists" in caplog.text and "boot-secret-123" not in caplog.text
    headers = sign_in(client, "root@example.com", "boot-secret-123")
    assert client.get("/api/auth/me", headers=headers).get_json()["user"]["role"] == "admin"


def test_bootstrap_promotes_an_existing_account_and_keeps_its_password(client, monkeypatch, caplog):
    register(client, email="owner@example.com")
    monkeypatch.setattr(Config, "ADMIN_EMAIL", "owner@example.com")
    monkeypatch.setattr(Config, "ADMIN_PASSWORD", "a-different-password")
    with caplog.at_level(logging.INFO):
        account_service.bootstrap_admin()
    assert "promoted to admin; its password was not changed" in caplog.text
    assert client.post("/api/auth/login", json={"email": "owner@example.com",
                                                "password": "a-different-password"}).status_code == 401
    headers = sign_in(client, "owner@example.com", PASSWORD)
    assert client.get("/api/auth/me", headers=headers).get_json()["user"]["role"] == "admin"


@pytest.mark.parametrize(("email", "password", "message"), [
    ("root@example.com", "", "Set both ADMIN_EMAIL and ADMIN_PASSWORD"),
    ("", "long-enough-pw", "Set both ADMIN_EMAIL and ADMIN_PASSWORD"),
    ("root@example.com", "short", "at least 8 characters"),
])
def test_bootstrap_skips_an_incomplete_configuration(client, database, monkeypatch, caplog, email, password, message):
    monkeypatch.setattr(Config, "ADMIN_EMAIL", email)
    monkeypatch.setattr(Config, "ADMIN_PASSWORD", password)
    with caplog.at_level(logging.WARNING):
        account_service.bootstrap_admin()
    assert message in caplog.text and database["users"].count_documents({}) == 0
    if password:
        assert password not in caplog.text


def run_create_admin(monkeypatch, *args):
    from scripts import create_admin

    monkeypatch.setattr(sys, "argv", ["create_admin", *args])
    create_admin.main()


def test_create_admin_script(client, monkeypatch, capsys):
    run_create_admin(monkeypatch, "--email", "Script@Example.com", "--password", "script-pass-1")
    assert "created" in capsys.readouterr().out
    assert sign_in(client, "script@example.com", "script-pass-1")
    register(client, email="recruiter@example.com")
    run_create_admin(monkeypatch, "--email", "recruiter@example.com")   # existing: no password needed
    assert "promoted" in capsys.readouterr().out
    with pytest.raises(SystemExit):
        run_create_admin(monkeypatch, "--email", "new@example.com", "--password", "short")
    with pytest.raises(SystemExit):
        run_create_admin(monkeypatch, "--email", "not-an-email", "--password", "long-enough")
    prompts = iter(["typed-pass-1", "typed-pass-1"])
    monkeypatch.setattr("getpass.getpass", lambda prompt="": next(prompts))
    run_create_admin(monkeypatch, "--email", "typed@example.com")
    assert sign_in(client, "typed@example.com", "typed-pass-1")


# ------------------------------------------------------------------ overview
def test_overview_shape_and_counts(client, auth, admin, candidate):
    board_module.set_board(make_board()[0])
    job = create_job(client, auth)
    create_job(client, auth, title="Closed role", status="closed")
    apply(client, job["slug"])
    apply(client, job["slug"], email="other@example.com")
    body = client.get("/api/admin/overview", headers=admin).get_json()
    assert set(body) == {"stats", "live_jobs", "llm", "embeddings", "series"}
    assert body["stats"] == {"users": 3, "recruiters": 1, "candidates": 1, "jobs": 2, "open_jobs": 1,
                             "applications": 2, "applications_last_7_days": 2}
    live = body["live_jobs"]
    assert set(live) == {"total", "updated_at", "sources"} and live["total"] > 0 and live["updated_at"]
    assert [source["id"] for source in live["sources"]] == ["remotive", "arbeitnow", "jobicy", "himalayas", "remoteok"]
    assert all(set(source) == {"id", "name", "ok", "count"} for source in live["sources"])
    assert sum(source["count"] for source in live["sources"]) == live["total"]
    assert body["llm"] == {"provider": "ollama", "model": Config.OLLAMA_MODEL, "reachable": True}
    assert body["embeddings"] == {"provider": "ollama", "model": "nomic-embed-text"}
    assert set(body["series"]) == {"days", "signups", "applications", "jobs_posted", "applications_by_stage"}
    assert body["series"]["applications_by_stage"] == {
        "applied": 2, "assessed": 0, "interviewed": 0, "shortlisted": 0, "rejected": 0, "hired": 0,
    }


def test_llm_reachability_is_reported(client, admin, llm):
    llm.fail = True
    assert client.get("/api/admin/overview", headers=admin).get_json()["llm"]["reachable"] is False


def test_series_is_thirty_utc_days_oldest_first_and_zero_filled(client, auth, candidate, database):
    job = create_job(client, auth)
    apply(client, job["slug"], email="a@example.com")
    apply(client, job["slug"], email="b@example.com")
    today = utcnow().date()

    def at(days_ago, hour=12):
        return datetime.combine(today - timedelta(days=days_ago), time(hour), tzinfo=timezone.utc)

    database["applications"].update_one({"email": "a@example.com"}, {"$set": {"created_at": at(3)}})
    database["applications"].update_one({"email": "b@example.com"}, {"$set": {"created_at": at(29, 0)}})
    database["users"].update_one({"role": "candidate"}, {"$set": {"created_at": at(1, 23)}})
    database["jobs"].update_one({}, {"$set": {"created_at": at(40)}})        # outside the window

    result = client.get("/api/admin/overview", headers=make_admin(client)).get_json()["series"]
    dates = [row["date"] for row in result["applications"]]
    assert result["days"] == 30 and len(dates) == 30 and dates == sorted(dates)
    assert dates[-1] == today.isoformat() and dates[0] == (today - timedelta(days=29)).isoformat()
    assert [row["date"] for row in result["signups"]] == dates == [row["date"] for row in result["jobs_posted"]]
    counts = {row["date"]: row["count"] for row in result["applications"]}
    assert counts[(today - timedelta(days=3)).isoformat()] == 1 and counts[dates[0]] == 1
    assert sum(counts.values()) == 2
    assert sum(row["count"] for row in result["jobs_posted"]) == 0
    signups = {row["date"]: row for row in result["signups"]}
    assert signups[(today - timedelta(days=1)).isoformat()] == {
        "date": (today - timedelta(days=1)).isoformat(), "recruiters": 0, "candidates": 1,
    }
    assert signups[today.isoformat()]["recruiters"] == 1                       # the admin is not counted
    assert sum(row["candidates"] + row["recruiters"] for row in result["signups"]) == 2


def test_series_day_boundaries_are_utc(client, database):
    # Indexes first, as in a running app. (mongomock ignores a partial filter
    # when an index is built over documents that already exist.)
    db.get_db()
    for application_id, moment in (("a_edge", datetime(2026, 12, 13, 0, 0, tzinfo=timezone.utc)),
                                   ("a_old", datetime(2026, 11, 13, 23, 59, tzinfo=timezone.utc))):
        database["applications"].insert_one({
            "_id": application_id, "token": f"c_{application_id}", "job_id": "j_1", "stage": "applied",
            "created_at": moment,
        })
    result = series(today=datetime(2026, 12, 13, 18, 0, tzinfo=timezone.utc))
    assert result["applications"][0] == {"date": "2026-11-14", "count": 0}   # 11-13 is day 31: excluded
    assert result["applications"][-1] == {"date": "2026-12-13", "count": 1}
    assert date.fromisoformat(result["applications"][-1]["date"]) - date.fromisoformat(
        result["applications"][0]["date"]) == timedelta(days=29)


def test_seeded_data_gives_the_charts_shape(client):
    from scripts.seed import seed

    seed(password="chosen-password")
    result = client.get("/api/admin/overview", headers=make_admin(client)).get_json()
    days_with_applications = [row for row in result["series"]["applications"] if row["count"]]
    assert len(days_with_applications) >= 6
    assert sum(1 for row in result["series"]["signups"] if row["candidates"]) >= 4
    assert sum(row["count"] for row in result["series"]["jobs_posted"]) == 3
    assert sum(result["series"]["applications_by_stage"].values()) == result["stats"]["applications"] == 8


# --------------------------------------------------------------------- users
def test_users_list_search_filters_pagination_and_counts(client, auth, candidate, admin):
    job = create_job(client, auth)
    create_job(client, auth, title="Second")
    apply(client, job["slug"])                                     # anonymous: never attached to the candidate
    apply(client, job["slug"], email="x@example.com")
    sign_in(client, "jane.doe@example.com")

    body = client.get("/api/admin/users", headers=admin).get_json()
    assert set(body) == {"users", "total", "page", "per_page"} and (body["total"], body["page"], body["per_page"]) == (3, 1, 25)
    rows = {row["email"]: row for row in body["users"]}
    assert all(set(row) == ADMIN_USER_FIELDS for row in body["users"])
    assert (rows["ada@example.com"]["jobs_count"], rows["ada@example.com"]["applications_count"]) == (2, 2)
    assert (rows["jane.doe@example.com"]["jobs_count"], rows["jane.doe@example.com"]["applications_count"]) == (0, 0)
    assert rows["root@example.com"]["role"] == "admin" and rows["root@example.com"]["disabled"] is False
    assert [row["email"] for row in body["users"]] == ["root@example.com", "jane.doe@example.com", "ada@example.com"]

    def emails(query):
        return [row["email"] for row in client.get(f"/api/admin/users{query}", headers=admin).get_json()["users"]]

    assert emails("?role=candidate") == ["jane.doe@example.com"]
    assert emails("?q=northwind") == ["ada@example.com"] and emails("?q=JANE doe") == ["jane.doe@example.com"]
    assert emails("?q=.*") == []                                    # the query is literal, not a regex
    page = client.get("/api/admin/users?page=2&per_page=2", headers=admin).get_json()
    assert (page["total"], page["page"], page["per_page"], len(page["users"])) == (3, 2, 2, 1)
    for bad in ("?role=owner", "?page=x", "?q=" + "x" * 101):
        assert client.get(f"/api/admin/users{bad}", headers=admin).status_code == 400, bad


def test_disabling_users(client, candidate, admin):
    me = client.get("/api/auth/me", headers=admin).get_json()["user"]["id"]
    target = client.get("/api/auth/me", headers=candidate).get_json()["user"]["id"]
    itself = client.patch(f"/api/admin/users/{me}", json={"disabled": True}, headers=admin)
    assert itself.status_code == 409 and error_code(itself) == "cannot_disable_self"
    for bad in ({}, {"disabled": "yes"}, {"disabled": 1}):
        assert client.patch(f"/api/admin/users/{target}", json=bad, headers=admin).status_code == 400
    missing = client.patch("/api/admin/users/u_missing", json={"disabled": True}, headers=admin)
    assert missing.status_code == 404 and error_code(missing) == "not_found"
    row = client.patch(f"/api/admin/users/{target}", json={"disabled": True}, headers=admin).get_json()["user"]
    assert set(row) == ADMIN_USER_FIELDS and row["disabled"] is True
    restored = client.patch(f"/api/admin/users/{target}", json={"disabled": False}, headers=admin).get_json()["user"]
    assert restored["disabled"] is False and sign_in(client, "jane.doe@example.com")


# ---------------------------------------------------------------------- jobs
def test_jobs_list_search_and_take_down(client, auth, admin):
    job = create_job(client, auth)
    create_job(client, auth, title="Hidden draft", status="draft")
    other = register(client, email="grace@globex.example", name="Grace", company="Globex")
    create_job(client, other, title="Product Designer")
    apply(client, job["slug"])

    body = client.get("/api/admin/jobs", headers=admin).get_json()
    assert set(body) == {"jobs", "total", "page", "per_page"} and body["total"] == 3
    rows = {row["title"]: row for row in body["jobs"]}
    assert all(set(row) == ADMIN_JOB_FIELDS for row in body["jobs"])
    data = rows["Data Engineer"]
    assert data["company"] == "Northwind" and data["applications_count"] == 1 and data["status"] == "open"
    assert set(data["owner"]) == {"id", "name", "email"} and data["owner"]["email"] == "ada@example.com"

    def titles(query):
        return sorted(row["title"] for row in client.get(f"/api/admin/jobs{query}", headers=admin).get_json()["jobs"])

    assert titles("?q=globex") == ["Product Designer"] and titles("?q=grace@globex") == ["Product Designer"]
    assert titles("?status=draft") == ["Hidden draft"] and titles("?q=data&status=open") == ["Data Engineer"]
    assert titles(f"?q={job['slug']}") == ["Data Engineer"]
    assert client.get("/api/admin/jobs?status=archived", headers=admin).status_code == 400

    closed = client.patch(f"/api/admin/jobs/{job['id']}", json={"status": "closed"}, headers=admin)
    assert closed.status_code == 200 and closed.get_json()["job"]["status"] == "closed"
    assert set(closed.get_json()["job"]) == ADMIN_JOB_FIELDS
    assert client.get(f"/api/public/jobs/{job['slug']}").status_code == 404
    client.patch(f"/api/admin/jobs/{job['id']}", json={"status": "open"}, headers=admin)
    assert client.get(f"/api/public/jobs/{job['slug']}").status_code == 200
    for bad in ({"status": "draft"}, {}, {"status": None}):
        assert client.patch(f"/api/admin/jobs/{job['id']}", json=bad, headers=admin).status_code == 400
    assert client.patch("/api/admin/jobs/j_missing", json={"status": "closed"}, headers=admin).status_code == 404


def test_admins_cannot_read_resumes_answers_or_scorecards(client, auth, admin, llm):
    llm.json_reply = {"score": 73, "notes": "REVIEW-NOTES-SECRET", "skills": [], "earned": 2, "rating": 9,
                      "feedback": "RATING-FEEDBACK-SECRET"}
    job = create_job(client, auth, interview={"question_count": 1})
    token = apply(client, job["slug"])
    client.post(f"/api/public/applications/{token}/assessment", json={"answers": [{"question_id": "q1", "response": 2}]})
    client.post(f"/api/public/applications/{token}/interview/start")
    client.post(f"/api/public/applications/{token}/interview/answer", json={"answer": "ANSWER-SECRET"})
    application_id = client.get(f"/api/jobs/{job['id']}/applications", headers=auth).get_json()["applications"][0]["id"]

    for method, path in (("get", f"/api/applications/{application_id}"),
                         ("post", f"/api/applications/{application_id}/ask"),
                         ("get", f"/api/jobs/{job['id']}/applications"), ("get", f"/api/jobs/{job['id']}"),
                         ("get", "/api/overview")):
        assert getattr(client, method)(path, headers=admin).status_code == 403, path
    responses = [client.get("/api/admin/overview", headers=admin), client.get("/api/admin/users", headers=admin),
                 client.get("/api/admin/jobs", headers=admin),
                 client.patch(f"/api/admin/jobs/{job['id']}", json={"status": "open"}, headers=admin)]
    for response in responses:
        assert response.status_code == 200
        body = response.get_json()
        if "series" in body:                      # the overview's own aggregate numbers are fine
            body = {key: value for key, value in body.items() if key != "series"}
        assert not keys_in(body) & PRIVATE_KEYS, (response.request.path, keys_in(body) & PRIVATE_KEYS)
        text = json.dumps(response.get_json())
        assert not any(secret in text for secret in ("REVIEW-NOTES-SECRET", "RATING-FEEDBACK-SECRET",
                                                     "ANSWER-SECRET", "Kafka", token))
