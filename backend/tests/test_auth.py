"""Accounts, bearer tokens and ownership isolation."""
import re
from datetime import timedelta

from db.documents import utcnow
from tests.conftest import apply, application_id_for, create_job, register, resume_upload


def test_register_returns_token_and_user(client):
    response = client.post("/api/auth/register", json={
        "name": "Ada  Recruiter", "email": "Ada@Example.com", "password": "correct horse", "company": "Northwind",
    })
    assert response.status_code == 201
    body = response.get_json()
    assert set(body) == {"token", "user"}
    assert body["user"] == {
        "id": body["user"]["id"], "name": "Ada Recruiter", "email": "ada@example.com", "company": "Northwind",
        "role": "recruiter", "created_at": body["user"]["created_at"],
    }
    assert body["user"]["id"].startswith("u_")
    assert re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", body["user"]["created_at"])
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {body['token']}"})
    assert me.get_json() == {"user": body["user"]}


def test_passwords_are_hashed_and_tokens_are_stored_hashed(client, database):
    token = register(client)["Authorization"].split()[1]
    user = database["users"].find_one()
    stored = database["auth_tokens"].find_one()
    assert database["users"].count_documents({}) == 1 and database["auth_tokens"].count_documents({}) == 1
    assert "correct horse" not in user["password_hash"] and user["password_hash"].startswith(("scrypt:", "pbkdf2:"))
    assert stored["token_hash"] != token and len(stored["token_hash"]) == 64
    assert user["_id"].startswith("u_") and user["email_lower"] == "ada@example.com"


def test_register_validation(client):
    def attempt(**changes):
        payload = {"name": "Ada", "email": "ada@example.com", "password": "longenough", **changes}
        return client.post("/api/auth/register", json=payload)

    for bad in ({"password": "short"}, {"email": "not-an-email"}, {"name": ""}, {"name": "x" * 500}, {"password": 12345678}):
        response = attempt(**bad)
        assert response.status_code == 400 and response.get_json()["error"]["code"] == "validation_error"
    assert attempt().status_code == 201
    duplicate = attempt(email="ADA@example.com")
    assert duplicate.status_code == 409 and duplicate.get_json()["error"]["code"] == "email_taken"


def test_login_and_wrong_credentials_share_one_message(client):
    register(client)
    good = client.post("/api/auth/login", json={"email": "ADA@example.com", "password": "correct horse"})
    assert good.status_code == 200 and set(good.get_json()) == {"token", "user"}
    wrong_password = client.post("/api/auth/login", json={"email": "ada@example.com", "password": "wrong horse"})
    unknown = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "correct horse"})
    assert wrong_password.status_code == unknown.status_code == 401
    assert wrong_password.get_json() == unknown.get_json()
    assert unknown.get_json()["error"]["code"] == "invalid_credentials"


def test_logout_revokes_only_that_token(client):
    first = register(client)
    second_token = client.post(
        "/api/auth/login", json={"email": "ada@example.com", "password": "correct horse"}
    ).get_json()["token"]
    assert client.post("/api/auth/logout", headers=first).get_json() == {"ok": True}
    assert client.get("/api/auth/me", headers=first).status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {second_token}"}).status_code == 200


def test_tokens_expire_after_seven_days(client, auth, database):
    token = database["auth_tokens"].find_one()
    assert timedelta(days=6, hours=23) < token["expires_at"] - utcnow() <= timedelta(days=7)
    # Expired but not yet removed by the TTL monitor (which runs about once a minute).
    database["auth_tokens"].update_many({}, {"$set": {"expires_at": utcnow() - timedelta(seconds=1)}})
    response = client.get("/api/auth/me", headers=auth)
    assert response.status_code == 401 and response.get_json()["error"]["code"] == "unauthorized"


def test_recruiter_routes_require_a_valid_bearer_token(client):
    routes = [
        ("get", "/api/auth/me"), ("post", "/api/auth/logout"), ("get", "/api/overview"),
        ("get", "/api/jobs"), ("post", "/api/jobs"), ("post", "/api/jobs/draft"),
        ("get", "/api/jobs/j_1"), ("patch", "/api/jobs/j_1"), ("delete", "/api/jobs/j_1"),
        ("get", "/api/jobs/j_1/applications"), ("post", "/api/jobs/j_1/applications"),
        ("get", "/api/applications/a_1"), ("patch", "/api/applications/a_1"),
        ("delete", "/api/applications/a_1"), ("post", "/api/applications/a_1/ask"),
    ]
    for headers in ({}, {"Authorization": "Bearer nonsense"}, {"Authorization": "Basic abc"}):
        for method, path in routes:
            response = getattr(client, method)(path, headers=headers)
            assert response.status_code == 401, (method, path)
            assert response.get_json()["error"]["code"] == "unauthorized"


def test_a_recruiter_cannot_see_or_change_another_recruiters_data(client):
    owner = register(client)
    intruder = register(client, email="mallory@example.com", name="Mallory")
    job = create_job(client, owner)
    apply(client, job["slug"])
    application_id = application_id_for(client, owner, job["id"])

    attempts = [
        client.get(f"/api/jobs/{job['id']}", headers=intruder),
        client.patch(f"/api/jobs/{job['id']}", json={"title": "Hacked"}, headers=intruder),
        client.delete(f"/api/jobs/{job['id']}", headers=intruder),
        client.get(f"/api/jobs/{job['id']}/applications", headers=intruder),
        client.post(f"/api/jobs/{job['id']}/applications", data=resume_upload(),
                    content_type="multipart/form-data", headers=intruder),
        client.get(f"/api/applications/{application_id}", headers=intruder),
        client.patch(f"/api/applications/{application_id}", json={"stage": "hired"}, headers=intruder),
        client.delete(f"/api/applications/{application_id}", headers=intruder),
        client.post(f"/api/applications/{application_id}/ask", json={"message": "hi"}, headers=intruder),
    ]
    for response in attempts:
        assert response.status_code == 404 and response.get_json()["error"]["code"] == "not_found"

    assert client.get("/api/jobs", headers=intruder).get_json() == {"jobs": []}
    overview = client.get("/api/overview", headers=intruder).get_json()
    assert overview["jobs"] == [] and overview["recent_applications"] == []
    assert overview["stats"]["candidates"] == 0
    # ... and nothing was changed for the owner.
    assert client.get(f"/api/jobs/{job['id']}", headers=owner).get_json()["job"]["title"] == "Data Engineer"
    detail = client.get(f"/api/applications/{application_id}", headers=owner).get_json()["application"]
    assert detail["stage"] == "applied"
