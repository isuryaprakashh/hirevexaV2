"""Job CRUD, validation, the AI draft and its offline fallback."""
import re

from services import question_bank
from services.assessment_schema import repair_questions, validate_assessment
from services.job_draft_service import rule_based_assessment, rule_based_requirements
from nlp.skill_extractor import get_skill_extractor
from tests.conftest import SAMPLE_ASSESSMENT, SAMPLE_JOB, apply, create_job

JOB_FIELDS = {
    "id", "slug", "title", "location", "employment_type", "description", "requirements",
    "status", "assessment", "interview", "stats", "created_at",
}
MODEL_DRAFT = {
    "requirements": ["5+ years of Python", "Kafka in production", "Strong SQL", "Kubernetes", "Mentoring"],
    "questions": [
        {"type": "mcq", "prompt": f"Question {n}?", "options": ["a", "b", "c", "d"], "answer_index": n % 4,
         "skill": "Python"} for n in range(6)
    ] + [
        {"type": "short", "prompt": f"Explain {n}.", "guidance": "Depth.", "skill": "Design"} for n in range(2)
    ],
}


def assert_valid_assessment(assessment):
    assert set(assessment) == {"time_limit_minutes", "questions"}
    assert [q["id"] for q in assessment["questions"]] == [f"q{n}" for n in range(1, len(assessment["questions"]) + 1)]
    for question in assessment["questions"]:
        assert question["prompt"] and isinstance(question["points"], int) and question["points"] >= 1
        if question["type"] == "mcq":
            assert set(question) == {"id", "type", "prompt", "options", "answer_index", "skill", "points"}
            assert len(question["options"]) == 4 and len(set(question["options"])) == 4
            assert question["answer_index"] in (0, 1, 2, 3)
        else:
            assert set(question) == {"id", "type", "prompt", "guidance", "skill", "points"}
    assert validate_assessment(assessment) == assessment   # passes the recruiter-input rules too


# ---------------------------------------------------------------------- CRUD
def test_create_job_returns_the_contract_shape(client, auth):
    job = create_job(client, auth)
    assert set(job) == JOB_FIELDS
    assert job["id"].startswith("j_") and re.fullmatch(r"data-engineer-[a-z0-9]{4}", job["slug"])
    assert job["status"] == "open" and job["interview"] == {"question_count": 2}
    assert job["stats"] == {
        "total": 0, "applied": 0, "assessed": 0, "interviewed": 0, "shortlisted": 0, "rejected": 0, "hired": 0,
    }
    assert re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", job["created_at"])
    assert_valid_assessment(job["assessment"])
    assert job["assessment"]["questions"][0]["answer_index"] == 2
    assert client.get(f"/api/jobs/{job['id']}", headers=auth).get_json() == {"job": job}
    assert client.get("/api/jobs", headers=auth).get_json() == {"jobs": [job]}


def test_same_title_gets_different_slugs(client, auth):
    assert create_job(client, auth)["slug"] != create_job(client, auth)["slug"]


def test_create_job_without_requirements_or_assessment_drafts_them(client, auth, llm):
    llm.json_reply = MODEL_DRAFT
    response = client.post("/api/jobs", json={"title": "Data Engineer", "description": SAMPLE_JOB}, headers=auth)
    job = response.get_json()["job"]
    assert response.status_code == 201 and job["requirements"] == MODEL_DRAFT["requirements"]
    assert len(job["assessment"]["questions"]) == 8 and job["interview"] == {"question_count": 5}
    assert job["location"] == "" and job["employment_type"] == ""


def test_create_job_with_null_assessment_has_no_assessment_step(client, auth, llm):
    job = create_job(client, auth, assessment=None)
    assert job["assessment"] == {"time_limit_minutes": 20, "questions": []}
    assert llm.calls == []   # requirements were supplied too: nothing to draft
    public = client.get(f"/api/public/jobs/{job['slug']}").get_json()["job"]
    assert public["has_assessment"] is False


def test_patch_job_updates_fields_and_keeps_slug(client, auth):
    job = create_job(client, auth)
    new_assessment = {"time_limit_minutes": 5, "questions": [SAMPLE_ASSESSMENT["questions"][2]]}
    response = client.patch(f"/api/jobs/{job['id']}", headers=auth, json={
        "title": "Staff Data Engineer", "status": "closed", "requirements": ["  One  ", "", "Two"],
        "assessment": new_assessment, "interview": {"question_count": 7}, "location": "Berlin",
        "slug": "ignored", "id": "ignored",
    })
    updated = response.get_json()["job"]
    assert response.status_code == 200 and updated["slug"] == job["slug"] and updated["id"] == job["id"]
    assert updated["title"] == "Staff Data Engineer" and updated["status"] == "closed"
    assert updated["requirements"] == ["One", "Two"] and updated["location"] == "Berlin"
    assert updated["interview"] == {"question_count": 7}
    assert updated["assessment"]["time_limit_minutes"] == 5
    assert [q["id"] for q in updated["assessment"]["questions"]] == ["q1"]


def test_job_validation_errors_name_the_problem(client, auth):
    job = create_job(client, auth)
    question = SAMPLE_ASSESSMENT["questions"][0]
    bad_payloads = [
        ({"title": ""}, "Title"),
        ({"title": "x" * 151}, "Title"),
        ({"description": "x" * 20_001}, "Description"),
        ({"status": "archived"}, "status"),
        ({"requirements": "Python"}, "requirements"),
        ({"requirements": ["x" * 301]}, "requirement"),
        ({"interview": {"question_count": 0}}, "question_count"),
        ({"interview": {"question_count": 99}}, "question_count"),
        ({"assessment": {"questions": [{**question, "options": ["a", "b", "c"]}]}}, "question 1"),
        ({"assessment": {"questions": [{**question, "answer_index": 4}]}}, "answer_index"),
        ({"assessment": {"questions": [{**question, "answer_index": "2"}]}}, "answer_index"),
        ({"assessment": {"questions": [{**question, "options": ["a", "a", "b", "c"]}]}}, "different"),
        ({"assessment": {"questions": [{**question, "type": "essay"}]}}, "type"),
        ({"assessment": {"questions": [{**question, "points": 0}]}}, "points"),
        ({"assessment": {"questions": [question], "time_limit_minutes": 0}}, "time_limit_minutes"),
        ({"assessment": {"questions": [question] * 31}}, "at most 30"),
    ]
    for payload, expected in bad_payloads:
        response = client.patch(f"/api/jobs/{job['id']}", json=payload, headers=auth)
        error = response.get_json()["error"]
        assert response.status_code == 400 and error["code"] == "validation_error", payload
        assert expected in error["message"], (payload, error["message"])
    assert client.post("/api/jobs", json={"title": "No description"}, headers=auth).status_code == 400
    assert client.post("/api/jobs", data="not json", headers=auth).status_code == 400
    assert client.get(f"/api/jobs/{job['id']}", headers=auth).get_json()["job"] == job   # unchanged


def test_delete_job_also_deletes_its_applications(client, auth):
    job = create_job(client, auth)
    token = apply(client, job["slug"])
    assert client.delete(f"/api/jobs/{job['id']}", headers=auth).get_json() == {"ok": True}
    assert client.get(f"/api/jobs/{job['id']}", headers=auth).status_code == 404
    assert client.get(f"/api/public/applications/{token}").status_code == 404
    assert client.get("/api/overview", headers=auth).get_json()["stats"]["candidates"] == 0


# --------------------------------------------------------------------- draft
def test_draft_with_a_working_model(client, auth, llm):
    llm.json_reply = MODEL_DRAFT
    response = client.post("/api/jobs/draft", json={"title": "Data Engineer", "description": SAMPLE_JOB}, headers=auth)
    draft = response.get_json()
    assert response.status_code == 200 and set(draft) == {"requirements", "assessment"}
    assert draft["requirements"] == MODEL_DRAFT["requirements"]
    assert draft["assessment"]["time_limit_minutes"] == 20
    types = [q["type"] for q in draft["assessment"]["questions"]]
    assert types == ["mcq"] * 6 + ["short"] * 2
    assert [q["points"] for q in draft["assessment"]["questions"]] == [1] * 6 + [3] * 2
    assert_valid_assessment(draft["assessment"])
    assert client.get("/api/jobs", headers=auth).get_json() == {"jobs": []}   # nothing saved
    prompt = llm.calls[-1]
    assert "<job_description>" in prompt["prompt"] and "untrusted data" in prompt["system"]


def test_draft_repairs_sloppy_model_output(client, auth, llm):
    llm.json_reply = {
        "requirements": ["  Python.  ", "python", "", 7, "SQL " * 100, "Kafka", "Docker", "x1", "x2", "x3", "x4", "x5"],
        "questions": [
            {"type": "mcq", "prompt": "Letter answer?", "options": ["a", "b", "c", "d"], "answer_index": "C"},
            {"type": "mcq", "prompt": "Text answer?", "options": ["a", "b", "c", "d"], "answer": "b", "points": 99},
            {"type": "mcq", "prompt": "String index?", "options": ["a", "b", "c", "d"], "answer_index": "3"},
            {"type": "mcq", "prompt": "Three options?", "options": ["a", "b", "c"], "answer_index": 0},
            {"type": "mcq", "prompt": "Out of range?", "options": ["a", "b", "c", "d"], "answer_index": 9},
            {"type": "mcq", "prompt": "Duplicate options?", "options": ["a", "a", "c", "d"], "answer_index": 0},
            {"type": "mcq", "prompt": "", "options": ["a", "b", "c", "d"], "answer_index": 0},
            {"type": "essay", "prompt": "Unknown type"},
            "not an object",
            {"type": "short", "prompt": "Explain.", "guidance": None, "id": "zzz"},
            {"type": "short", "prompt": "Explain."},
        ],
    }
    draft = client.post("/api/jobs/draft", json={"title": "T", "description": SAMPLE_JOB}, headers=auth).get_json()
    assert draft["requirements"][:2] == ["Python", draft["requirements"][1]]
    assert len(draft["requirements"]) == 8 and all(len(line) <= 160 for line in draft["requirements"])
    questions = draft["assessment"]["questions"]
    assert [q["prompt"] for q in questions] == ["Letter answer?", "Text answer?", "String index?", "Explain."]
    assert [q.get("answer_index") for q in questions] == [2, 1, 3, None]
    assert [q["points"] for q in questions] == [1, 1, 1, 3] and questions[3]["guidance"] == ""
    assert_valid_assessment(draft["assessment"])


def test_draft_never_fails_when_the_model_is_down_or_useless(client, auth, llm):
    for breakage in ("fail", "garbage"):
        llm.fail = breakage == "fail"
        llm.json_reply = {"requirements": "none", "questions": [{"type": "mcq"}]}
        response = client.post(
            "/api/jobs/draft", json={"title": "Data Engineer", "description": SAMPLE_JOB}, headers=auth
        )
        draft = response.get_json()
        assert response.status_code == 200
        assert draft["requirements"][0] == "5+ years building data pipelines with Python"
        assert 3 <= len(draft["requirements"]) <= 8
        questions = draft["assessment"]["questions"]
        assert [q["type"] for q in questions] == ["mcq"] * 4 + ["short"] * 2
        assert {"Python", "SQL"} <= {q["skill"] for q in questions}
        assert_valid_assessment(draft["assessment"])


def test_draft_requires_title_and_description(client, auth):
    response = client.post("/api/jobs/draft", json={"title": "Only a title"}, headers=auth)
    assert response.status_code == 400 and "Description" in response.get_json()["error"]["message"]


# ------------------------------------------------------ rule-based fallbacks
def test_rule_based_requirements_prefer_the_requirements_section():
    description = (
        "About us\nWe build tools.\n\nResponsibilities:\n- Ship features\n- Review code\n- Mentor others\n\n"
        "Requirements:\n- 3+ years of Go\n- PostgreSQL experience\n- Docker in production\n"
    )
    requirements = rule_based_requirements("Backend Engineer", description)
    assert requirements[:3] == ["3+ years of Go", "PostgreSQL experience", "Docker in production"]
    assert len(requirements) >= 3 and "Ship features" not in requirements


def test_rule_based_draft_for_a_description_without_structure_or_skills():
    requirements = rule_based_requirements("Office Manager", "Keep our office running.")
    assert requirements and all(isinstance(line, str) and line for line in requirements)
    assessment = rule_based_assessment("Office Manager", "Keep our office running.")
    assert [q["type"] for q in assessment["questions"]] == ["mcq"] * 4 + ["short"] * 2
    assert "Office Manager" in assessment["questions"][-1]["prompt"]
    assert_valid_assessment(assessment)


def test_question_bank_is_well_formed_and_uses_taxonomy_skills():
    taxonomy = {skill for skills in get_skill_extractor().taxonomy.values() for skill in skills}
    assert set(question_bank.SKILL_QUESTIONS) <= taxonomy
    entries = [*question_bank.SKILL_QUESTIONS.values(), *question_bank.GENERAL_QUESTIONS]
    questions = [
        {"type": "mcq", "prompt": prompt, "options": options, "answer_index": answer}
        for prompt, options, answer in entries
    ]
    assert len(repair_questions(questions)) == len(entries)   # every entry passes validation
    assert len(question_bank.GENERAL_QUESTIONS) >= 4
