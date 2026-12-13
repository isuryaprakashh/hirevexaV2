"""The rule-based resume quality report and its public route."""
import json

import pytest

from config import Config
from parsing.resume_parser import parse_resume
from services.resume_quality import CHECKS, analyze, grade_for, is_action_verb, status_for
from tests.conftest import SAMPLE_RESUME, resume_upload

QUALITY_FIELDS = {"score", "grade", "word_count", "checks", "suggestions", "ai_rewrite"}
CHECK_IDS = ["contact", "sections", "impact", "verbs", "length", "skills", "clarity"]

LONG_BULLET = (
    "- I am a hard-working team player and my colleagues trust me with everything that matters to "
    "customers and to the managers who rely on our team to keep every single customer happy no matter "
    "what happens."
)
WEAK_RESUME = f"""Sam Writer
sam@example.com

EXPERIENCE
Shopline - Support Specialist    2018 - Present
- Responsible for answering customer questions every day.
- Helped the team with onboarding of new staff members.
- Maintained billing services in Python and SQL.
- Wrote help articles about our refund process in 2021.
{LONG_BULLET}
"""


def strong_resume(extra_bullets=60):
    bullets = "\n".join(
        f"- Reduced cloud costs by {n + 5}% across {n + 2} services by automating capacity planning in Python."
        for n in range(extra_bullets)
    )
    return (
        "Ada Lovelace\nada@example.com | +44 20 7946 0958 | linkedin.com/in/ada | github.com/ada\n\n"
        "SUMMARY\nPlatform engineer with 9 years of experience building reliable cloud systems.\n\n"
        "EXPERIENCE\nNorthwind - Staff Engineer    Jan 2018 - Present\n" + bullets + "\n\n"
        "EDUCATION\nB.Sc. in Computer Science, University of Manchester    2010 - 2014\n\n"
        "SKILLS\nPython, Go, SQL, PostgreSQL, Kafka, Docker, Kubernetes, Terraform, AWS, Git\n"
    )


def checks_of(report):
    return {check["id"]: check for check in report["checks"]}


# ---------------------------------------------------------------- the shape
def test_report_has_the_contract_shape_and_a_consistent_score():
    report = analyze(SAMPLE_RESUME)
    assert set(report) == QUALITY_FIELDS and report["ai_rewrite"] is None
    assert [check["id"] for check in report["checks"]] == CHECK_IDS
    assert [(c["id"], c["label"], c["weight"]) for c in report["checks"]] == list(CHECKS)
    assert sum(check["weight"] for check in report["checks"]) == 100
    for check in report["checks"]:
        assert set(check) == {"id", "label", "score", "weight", "status", "detail"}
        assert 0 <= check["score"] <= 100 and check["detail"].endswith(".")
        assert check["status"] == status_for(check["score"])
    weighted = sum(c["score"] * c["weight"] for c in report["checks"]) / 100
    assert report["score"] == int(weighted + 0.5) and report["grade"] == grade_for(report["score"])
    assert report["word_count"] > 50
    assert analyze(SAMPLE_RESUME) == report                        # deterministic


@pytest.mark.parametrize(("score", "grade"), [
    (0, "Needs work"), (49, "Needs work"), (50, "Fair"), (69, "Fair"), (70, "Good"), (84, "Good"),
    (85, "Strong"), (100, "Strong"),
])
def test_grade_bands(score, grade):
    assert grade_for(score) == grade


@pytest.mark.parametrize(("score", "status"), [(100, "pass"), (80, "pass"), (79, "warn"), (50, "warn"), (49, "fail")])
def test_status_thresholds(score, status):
    assert status_for(score) == status


def test_a_strong_resume_passes_every_check_and_gets_no_suggestions():
    report = analyze(strong_resume())
    assert report["grade"] == "Strong" and report["score"] == 100
    assert {check["status"] for check in report["checks"]} == {"pass"}
    assert report["suggestions"] == []


# ------------------------------------------------------------------ checks
def test_contact_points_and_detail():
    full = checks_of(analyze(SAMPLE_RESUME))["contact"]
    assert full["score"] == 100 and full["detail"] == "Email, phone and a profile link found."
    email_only = checks_of(analyze(WEAK_RESUME))["contact"]
    assert email_only["score"] == 50
    assert email_only["detail"] == "Found email; no phone or profile link."


def test_structure_counts_the_four_key_sections():
    no_summary = SAMPLE_RESUME.replace("PROFESSIONAL SUMMARY\n", "")
    check = checks_of(analyze(no_summary))["sections"]
    assert (check["score"], check["status"], check["detail"]) == (75, "warn", "No summary section.")
    assert checks_of(analyze(SAMPLE_RESUME))["sections"]["score"] == 100


def test_impact_counts_numbers_but_not_years_and_quotes_the_vague_bullets():
    report = analyze(WEAK_RESUME)
    impact = checks_of(report)["impact"]
    assert impact["detail"] == "0 of 5 bullets include a number."   # "in 2021" is a date, not a result
    assert impact["score"] == 0 and impact["status"] == "fail"
    suggestion = next(s for s in report["suggestions"] if s["check"] == "impact")
    assert suggestion["title"] == "Add numbers to your results"
    assert "Maintained billing services in Python and SQL." in suggestion["examples"]
    assert 1 <= len(suggestion["examples"]) <= 3


def test_impact_score_reaches_full_marks_at_sixty_percent():
    bullets = ["- Cut build times by 40% with remote caching.", "- Built a billing service for 2M users.",
               "- Led the migration of the monolith to services.", "- Automated weekly reporting for the team."]
    text = "Jo\njo@example.com\n\nEXPERIENCE\n" + "\n".join(bullets)
    assert checks_of(analyze(text))["impact"]["score"] == 83        # 2 of 4 = 50 %, / 60 % target


def test_action_verbs_flag_weak_openers_with_examples():
    report = analyze(WEAK_RESUME)
    verbs = checks_of(report)["verbs"]
    assert verbs["detail"] == "2 of 5 bullets start with an action verb."
    suggestion = next(s for s in report["suggestions"] if s["check"] == "verbs")
    assert suggestion["examples"][0] == "Responsible for answering customer questions every day."
    assert "Helped the team with onboarding of new staff members." in suggestion["examples"]


@pytest.mark.parametrize("word", ["Built", "build", "builds", "Led", "leads", "Analyzed", "analyse", "optimises",
                                  "Reduced", "reduce", "Spearheaded", "Automated"])
def test_action_verbs_are_recognised_in_any_tense(word):
    assert is_action_verb(word)


@pytest.mark.parametrize("word", ["Responsible", "Helped", "Worked", "I", "The", "", "Python"])
def test_non_verbs_are_not_action_verbs(word):
    assert not is_action_verb(word)


@pytest.mark.parametrize(("words", "score", "status"), [
    (75, 20, "fail"), (150, 40, "fail"), (225, 65, "warn"), (300, 100, "pass"), (900, 100, "pass"),
    (1100, 85, "pass"), (1300, 70, "warn"), (5000, 40, "fail"),
])
def test_length_bands(words, score, status):
    text = "Name\nn@example.com\n\nSUMMARY\n" + " ".join(["word"] * (words - 3))
    check = checks_of(analyze(text))["length"]
    assert (check["score"], check["status"]) == (score, status), check
    assert analyze(text)["word_count"] == words


def test_skills_need_eight_recognised_skills_and_a_section_sets_a_floor():
    assert checks_of(analyze(SAMPLE_RESUME))["skills"]["score"] == 100
    weak = checks_of(analyze(WEAK_RESUME))["skills"]
    assert weak["score"] == 25 and "No dedicated skills section." in weak["detail"]   # python and sql
    with_section = checks_of(analyze(WEAK_RESUME + "\nSKILLS\nCustomer support\n"))["skills"]
    assert with_section["score"] == 50


def test_clarity_penalises_long_bullets_first_person_and_buzzwords():
    report = analyze(WEAK_RESUME)
    clarity = checks_of(report)["clarity"]
    # One bullet over 30 words (-10), "I", "my", "me" (-15), two buzzwords (-20).
    assert clarity["score"] == 55 and clarity["status"] == "warn"
    assert '"team player"' in clarity["detail"] and "(I, my, me)" in clarity["detail"]
    # Seven checks lost points and clarity lost the fewest, so it is the one cut by the limit of six.
    assert len(report["suggestions"]) == 6 and "clarity" not in [s["check"] for s in report["suggestions"]]
    chatty = analyze(strong_resume(10).replace("\n\nEDUCATION", f"\n{LONG_BULLET}\n\nEDUCATION"))
    suggestion = next(s for s in chatty["suggestions"] if s["check"] == "clarity")
    assert suggestion["title"] == "Make the writing shorter and more direct"
    assert suggestion["examples"] and suggestion["examples"][0].startswith("I am a hard-working team player")


# ------------------------------------------------------------- suggestions
def test_suggestions_are_ordered_by_lost_weighted_points_and_quote_the_resume():
    report = analyze(WEAK_RESUME)
    checks = checks_of(report)
    lost = [(100 - checks[s["check"]]["score"]) * checks[s["check"]]["weight"] for s in report["suggestions"]]
    assert lost == sorted(lost, reverse=True) and len(report["suggestions"]) <= 6
    assert report["suggestions"][0]["check"] == "impact"            # 25 weight x 100 lost
    flat = " ".join(parse_resume(WEAK_RESUME).text.split())
    for suggestion in report["suggestions"]:
        assert set(suggestion) == {"check", "title", "detail", "examples"}
        assert suggestion["check"] in CHECK_IDS and checks[suggestion["check"]]["score"] < 100
        for example in suggestion["examples"]:
            assert example.removesuffix("...") in flat               # real quotes, never invented


def test_long_examples_are_cut_at_a_word_boundary():
    verbs = next(s for s in analyze(WEAK_RESUME)["suggestions"] if s["check"] == "verbs")
    long_example = verbs["examples"][2]
    assert long_example.endswith("...") and len(long_example) <= 163
    assert LONG_BULLET.removeprefix("- ").startswith(long_example.removesuffix("..."))


def test_tiny_text_and_resumes_without_bullets_are_handled():
    tiny = analyze("hello")
    assert tiny["grade"] == "Needs work" and tiny["word_count"] == 1
    impact = checks_of(tiny)["impact"]
    assert impact["score"] == 0 and impact["detail"] == "No bullet points or experience sentences found to check."
    assert [s["check"] for s in tiny["suggestions"]].count("verbs") == 0   # one "add bullets" request only
    assert analyze("")["word_count"] == 0

    prose = ("Kim Lee\nkim@example.com\n\nEXPERIENCE\nAcme - Engineer 2019 - Present\n"
             "Built the payments platform used by 3 million customers. Worked on internal tooling for the "
             "support team every week.")
    report = analyze(prose)
    assert checks_of(report)["impact"]["detail"] == "1 of 2 experience sentences include a number."
    assert checks_of(report)["verbs"]["detail"] == "1 of 2 experience sentences start with an action verb."


# -------------------------------------------------------------------- route
def test_public_route_returns_the_report_and_stores_nothing(client, database):
    response = client.post("/api/public/resume-quality", data=resume_upload(), content_type="multipart/form-data")
    assert response.status_code == 200 and set(response.get_json()) == QUALITY_FIELDS
    assert response.get_json() == json.loads(json.dumps(analyze(parse_resume(SAMPLE_RESUME).text)))
    assert all(database[name].count_documents({}) == 0 for name in database.list_collection_names())


def test_public_route_validation_and_rate_limit(client, monkeypatch):
    missing = client.post("/api/public/resume-quality", data={}, content_type="multipart/form-data")
    assert missing.status_code == 400 and missing.get_json()["error"]["code"] == "validation_error"
    wrong_type = client.post(
        "/api/public/resume-quality", data=resume_upload(filename="cv.exe"), content_type="multipart/form-data"
    )
    assert wrong_type.status_code == 400
    monkeypatch.setattr(Config, "RATE_LIMIT_RESUME_QUALITY_PER_MINUTE", 1)
    from security.rate_limit import limiter
    limiter.reset()

    def post():
        return client.post("/api/public/resume-quality", data=resume_upload(), content_type="multipart/form-data")

    assert post().status_code == 200
    limited = post()
    assert limited.status_code == 429 and limited.get_json()["error"]["code"] == "rate_limited"
    assert "Retry-After" in limited.headers
