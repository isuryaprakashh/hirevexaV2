"""Fill the database with demo data for local development.

    python -m scripts.seed                    # random password, printed once
    python -m scripts.seed --password secret123

Creates a demo recruiter with three jobs and candidates at different stages
of the pipeline, and a demo candidate account (same password) with a saved
resume, two linked applications and two saved jobs, so every screen has
something to show. Some applicants also get candidate accounts, and creation
dates are spread over the last 30 days so the admin charts have shape. Run it
again to reset: the seeded accounts and everything they own are replaced.

No language model or embedding server is needed or contacted. The candidates
go through the real services (analysis, assessment grading, interview) with a
scripted stand-in for the model, and the resume match uses the built-in
TF-IDF fallback, so the stored data has exactly the shape production data has.
"""
from __future__ import annotations

import argparse
import itertools
import secrets
from dataclasses import dataclass
from datetime import timedelta

from config import Config
from db import DatabaseConfigError, init_db
from db.documents import ROLE_CANDIDATE, ROLE_RECRUITER, Record, utcnow
from db.repositories import applications, jobs, saved_jobs, tokens, users
from parsing.resume_parser import parse_resume
from rag.pipeline import RagPipeline
from security.auth import hash_password
from services import application_service, candidate_service, job_service
from services.assessment_schema import QUESTION_MCQ
from services.assessment_service import AssessmentService
from services.interview_service import InterviewService
from services.job_draft_service import rule_based_assessment, rule_based_requirements
from services.scoring import ScoringService

DEMO_EMAIL = "demo@hirevexa.local"
DEMO_CANDIDATE_EMAIL = "demo.candidate@hirevexa.local"
_RECRUITER_DAYS_AGO = 29
_INTERVIEW_QUESTIONS = (
    "Which project on your resume best shows what you would bring to this role?",
    "What was the hardest technical decision in that project, and how did you make it?",
    "How do you make sure your work keeps working after it ships?",
    "Tell me about a time you had to learn something quickly to deliver.",
    "What would you want to improve in your first three months here?",
)


@dataclass(frozen=True)
class Candidate:
    name: str
    email: str
    resume: str
    strength: int            # 1-10: drives every scripted "model" judgement
    progress: str            # applied | assessed | interviewed
    stage: str | None = None  # recruiter decision applied at the end, if any
    days_ago: int = 0        # when the application was made
    account: bool = False    # the applicant also has a candidate account


class ScriptedModel:
    """Answers the services' prompts the way a model would, deterministically."""

    def __init__(self) -> None:
        self.strength = 5
        self._questions = itertools.cycle(_INTERVIEW_QUESTIONS)

    def generate_text(self, prompt: str, system: str | None = None, max_tokens: int | None = None) -> str:
        return next(self._questions)

    def generate_json(self, prompt: str, system: str | None = None, max_tokens: int | None = None) -> dict:
        if '"earned"' in prompt:
            return {"earned": max(0, self.strength - 7), "feedback": "Covers the main points with a concrete example."}
        if '"rating"' in prompt:
            return {"rating": self.strength, "feedback": "Structured answer with relevant detail."}
        return {
            "score": self.strength * 10,
            "notes": "Demo assessment: experience lines up with the core requirements of the role.",
            "skills": [],
        }


DEMO_CANDIDATE_RESUME = (
    "Alex Morgan\ndemo.candidate@hirevexa.local | +1 555 0199 | github.com/alexmorgan\n\n"
    "SUMMARY\nBackend engineer with 6 years of experience building Python services and data pipelines.\n\n"
    "EXPERIENCE\nLumen Analytics - Senior Backend Engineer    Feb 2021 - Present\n"
    "- Built a Kafka ingestion pipeline handling 40,000 events per second.\n"
    "- Reduced p95 API latency by 35% by redesigning PostgreSQL indexes.\n"
    "- Responsible for the on-call rotation and incident reviews.\n"
    "- Mentored three junior engineers through their first production launches.\n"
    "Brightline - Software Engineer    Jun 2018 - Jan 2021\n"
    "- Developed REST APIs with Flask and SQL for the billing team.\n"
    "- Maintained billing services in Python and SQL.\n\n"
    "EDUCATION\nB.Sc. in Computer Science, University of Leeds    2014 - 2018\n\n"
    "SKILLS\nPython, SQL, PostgreSQL, Kafka, Docker, Kubernetes, AWS, Flask, Git\n"
)

JOBS = [
    {
        "title": "Senior Full-Stack Engineer", "location": "Remote", "employment_type": "Full-time",
        "status": "open", "days_ago": 27,
        "description": (
            "We are looking for a senior engineer to build our customer platform end to end.\n\n"
            "Requirements:\n"
            "- 5+ years building web applications with React and TypeScript\n"
            "- Strong Python or Node.js backend experience\n"
            "- PostgreSQL and SQL at scale\n"
            "- Docker, CI/CD and AWS in production\n"
            "- Clear written communication in a remote team\n"
        ),
        "candidates": [
            Candidate("Priya Raman", "priya@example.com", (
                "Priya Raman\npriya@example.com | +1 555 0134 | github.com/priyaraman\n\n"
                "SUMMARY\nFull-stack engineer with 7 years of experience in React, TypeScript and Python.\n\n"
                "EXPERIENCE\nNorthwind - Senior Engineer    Jan 2020 - Present\n"
                "- Built GraphQL and REST APIs on PostgreSQL serving 2M requests a day.\n"
                "- Led the move to Docker and CI/CD on AWS.\n\n"
                "SKILLS\nReact, TypeScript, Python, Node.js, PostgreSQL, SQL, Docker, AWS, Git\n"
            ), 9, "interviewed", "shortlisted", days_ago=25, account=True),
            Candidate("Marcus Lee", "marcus@example.com", (
                "Marcus Lee\nmarcus@example.com | +1 555 0177\n\n"
                "EXPERIENCE\nBrightapps - Frontend Developer    Mar 2021 - Present\n"
                "- Built dashboards with React and JavaScript.\n- Wrote unit tests and reviewed pull requests.\n\n"
                "SKILLS\nReact, JavaScript, HTML, CSS, Git\n"
            ), 7, "interviewed", days_ago=21),
            Candidate("Elena Petrova", "elena@example.com", (
                "Elena Petrova\nelena@example.com\n\n"
                "EXPERIENCE\nDataline - Backend Engineer    Jun 2019 - Present\n"
                "- Python services with Flask and PostgreSQL.\n- Deployed with Docker on AWS.\n\n"
                "SKILLS\nPython, Flask, PostgreSQL, SQL, Docker, AWS\n"
            ), 8, "assessed", days_ago=14, account=True),
            Candidate("Tom Becker", "tom@example.com", (
                "Tom Becker\ntom@example.com\n\n"
                "EXPERIENCE\nShopline - Support Specialist    2018 - Present\n"
                "- Answered customer questions and wrote help articles.\n\n"
                "SKILLS\nCustomer support, Excel\n"
            ), 3, "applied", days_ago=6),
        ],
    },
    {
        "title": "Data Engineer", "location": "Berlin, Germany", "employment_type": "Full-time",
        "status": "open", "days_ago": 20,
        "description": (
            "Join the data platform team and own our pipelines.\n\n"
            "What we are looking for:\n"
            "- 3+ years building data pipelines with Python and SQL\n"
            "- Experience with Kafka or another streaming system\n"
            "- Kubernetes and Docker in production\n"
            "- Good understanding of data modelling\n"
        ),
        "candidates": [
            Candidate("Jane Doe", "jane@example.com", (
                "Jane Doe\njane@example.com | linkedin.com/in/janedoe\n\n"
                "EXPERIENCE\nAcme Corp - Senior Data Engineer    Jan 2019 - Present\n"
                "- Built streaming pipelines with Python, Kafka and Kubernetes.\n\n"
                "SKILLS\nPython, SQL, Kafka, Kubernetes, Docker\n"
            ), 9, "assessed", days_ago=17, account=True),
            Candidate("Sam Okafor", "sam@example.com", (
                "Sam Okafor\nsam@example.com\n\n"
                "EXPERIENCE\nRetailCo - Analyst    2021 - Present\n- Weekly sales reports in Excel and SQL.\n\n"
                "SKILLS\nSQL, Excel\n"
            ), 4, "applied", "rejected", days_ago=11, account=True),
        ],
    },
    {
        "title": "Product Designer", "location": "London, UK", "employment_type": "Contract",
        "status": "draft", "days_ago": 9,
        "description": (
            "Design clear, accessible product experiences with our engineers.\n\n"
            "Requirements:\n- A portfolio of shipped product work\n- Strong interaction design in Figma\n"
            "- Experience running user research\n"
        ),
        "candidates": [],
    },
]
# The demo candidate's own applications: (job title, progress, days ago).
DEMO_CANDIDATE_APPLICATIONS = (("Senior Full-Stack Engineer", "assessed", 4), ("Data Engineer", "applied", 2))
DEMO_CANDIDATE_DAYS_AGO = 5


def _days_ago(days: int, hour: int = 10):
    """A moment ``days`` UTC days back at a fixed hour, so related records keep their order."""
    now = utcnow()
    return min(now, (now - timedelta(days=days)).replace(hour=hour, minute=0, second=0, microsecond=0))


def _seeded_emails() -> list[str]:
    applicants = [c.email for spec in JOBS for c in spec["candidates"] if c.account]
    return [DEMO_EMAIL, DEMO_CANDIDATE_EMAIL, *applicants]


def _reset(emails: list[str]) -> None:
    """Remove the seeded accounts and everything they own (jobs, applications, bookmarks)."""
    for email in emails:
        user = users.by_email(email)
        if user is None:
            continue
        owned = jobs.ids_for_owner(user["id"])
        if owned:
            applications.delete_for_jobs(owned)
            jobs.delete_for_owner(user["id"])
        saved_jobs.delete_for_user(user["id"])
        tokens.delete_for_user(user["id"])
        users.delete(user["id"])


def _account(name: str, email: str, password: str, role: str, days_ago: int, company: str = "") -> Record:
    user = users.create(name=name, email=email, password_hash=hash_password(password), role=role, company=company)
    return users.update(user["id"], {"created_at": _days_ago(days_ago, hour=8)})


def _create_job(user_id: str, spec: dict) -> Record:
    job = job_service.create(user_id, {
        "title": spec["title"],
        "location": spec["location"],
        "employment_type": spec["employment_type"],
        "description": spec["description"],
        "requirements": rule_based_requirements(spec["title"], spec["description"]),
        "assessment": rule_based_assessment(spec["title"], spec["description"]),
        "interview_question_count": 3,
        "status": spec["status"],
    })
    return jobs.update(job["id"], {"created_at": _days_ago(spec["days_ago"], hour=9)})


def _answers(questions: list[dict], strength: int) -> list[dict]:
    """Multiple choice: correct for the first ``strength`` tenths of the questions."""
    mcq = [question for question in questions if question["type"] == QUESTION_MCQ]
    correct = round(len(mcq) * strength / 10)
    answers = []
    for question in questions:
        if question["type"] == QUESTION_MCQ:
            right = question["answer_index"]
            answers.append({
                "question_id": question["id"],
                "response": right if mcq.index(question) < correct else (right + 1) % 4,
            })
        else:
            answers.append({
                "question_id": question["id"],
                "response": "In my last role I owned this end to end; here is what I did and what I learned.",
            })
    return answers


def _add_candidate(
    job: Record, candidate: Candidate, model: ScriptedModel, scorer: ScoringService,
    candidate_user_id: str | None = None,
) -> None:
    model.strength = candidate.strength
    application = application_service.create(
        job, parse_resume(candidate.resume), candidate.name, candidate.email,
        candidate_user_id=candidate_user_id,
    )
    application_id, token = application["id"], application["token"]
    application_service.analyze(application_id, scorer)
    if candidate.progress in ("assessed", "interviewed"):
        AssessmentService(model).submit(token, _answers(job["assessment"]["questions"], candidate.strength))
    if candidate.progress == "interviewed":
        interview = InterviewService(model)
        interview.start(token)
        for _ in range(job["interview_question_count"]):
            interview.answer(token, "I would start by understanding the goal, then deliver in small, tested steps.")
    changes = {"created_at": _days_ago(candidate.days_ago, hour=11)}
    if candidate.stage:
        changes["stage"] = candidate.stage
    applications.update(application_id, changes)


def _seed_demo_candidate(password: str, jobs_by_title: dict[str, Record], model, scorer) -> None:
    user = _account("Alex Morgan", DEMO_CANDIDATE_EMAIL, password, ROLE_CANDIDATE, DEMO_CANDIDATE_DAYS_AGO)
    parsed = parse_resume(DEMO_CANDIDATE_RESUME)
    candidate_service.save_resume(user["id"], parsed, "alex-morgan-resume.txt")
    users.update(user["id"], {"headline": "Senior Backend Engineer", "location": "Leeds, UK", "phone": "+1 555 0199"})
    for title, progress, days_ago in DEMO_CANDIDATE_APPLICATIONS:
        _add_candidate(
            jobs_by_title[title],
            Candidate("Alex Morgan", DEMO_CANDIDATE_EMAIL, DEMO_CANDIDATE_RESUME, 8, progress, days_ago=days_ago),
            model, scorer, candidate_user_id=user["id"],
        )
    full_stack = jobs_by_title["Senior Full-Stack Engineer"]
    saved_jobs.save(user["id"], "hirevexa", full_stack["slug"], {
        "title": full_stack["title"], "company": "Northwind Labs", "location": full_stack["location"], "url": None,
    })
    saved_jobs.save(user["id"], "live", "remotive:demo-listing", {
        "title": "Platform Engineer (demo listing)", "company": "Example Remote Co.", "location": "Worldwide",
        "url": "https://remotive.com/remote-jobs",
    })


def seed(email: str = DEMO_EMAIL, password: str | None = None) -> tuple[str, str]:
    """Create (or reset) the demo accounts. Returns ``(recruiter email, password)``.

    The demo candidate (``DEMO_CANDIDATE_EMAIL``) uses the same password.
    """
    password = password or secrets.token_urlsafe(9)
    if not init_db():
        raise SystemExit("MongoDB is not reachable; see the log line above.")
    _reset([email, *_seeded_emails()])
    recruiter = _account("Demo Recruiter", email, password, ROLE_RECRUITER, _RECRUITER_DAYS_AGO, "Northwind Labs")
    model = ScriptedModel()
    # No embedder: the resume match uses the TF-IDF fallback, fully offline.
    scorer = ScoringService(model, RagPipeline(None))
    jobs_by_title: dict[str, Record] = {}
    for spec in JOBS:
        job = _create_job(recruiter["id"], spec)
        jobs_by_title[spec["title"]] = job
        for candidate in spec["candidates"]:
            account_id = None
            if candidate.account:
                account_id = _account(
                    candidate.name, candidate.email, secrets.token_urlsafe(12), ROLE_CANDIDATE,
                    candidate.days_ago + 1,
                )["id"]
            _add_candidate(job, candidate, model, scorer, account_id)
    _seed_demo_candidate(password, jobs_by_title, model, scorer)
    return email, password


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed demo data for local development.")
    parser.add_argument("--email", default=DEMO_EMAIL)
    parser.add_argument("--password", help=f"at least {Config.MIN_PASSWORD_CHARS} characters; random if omitted")
    args = parser.parse_args()
    if args.password and len(args.password) < Config.MIN_PASSWORD_CHARS:
        parser.error(f"--password must be at least {Config.MIN_PASSWORD_CHARS} characters")
    try:
        email, password = seed(args.email.lower(), args.password)
    except DatabaseConfigError as error:
        raise SystemExit(str(error)) from None
    user = users.by_email(email)
    open_jobs = [job for job in jobs.list_for_owner(user["id"]) if job["status"] == "open"]
    print("Demo data ready.")
    print(f"  Recruiter: {email}")
    print(f"  Candidate: {DEMO_CANDIDATE_EMAIL}")
    print(f"  Password (both): {password}")
    for job in open_jobs:
        print(f"  Public job link: {Config.FRONTEND_BASE_URL}/jobs/{job['slug']}")


if __name__ == "__main__":
    main()
