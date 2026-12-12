"""Fill the database with demo data for local development.

    python -m scripts.seed                    # random password, printed once
    python -m scripts.seed --password secret123

Creates a demo recruiter with three jobs and candidates at different stages
of the pipeline, so every screen has something to show. Run it again to reset
the demo account: its previous jobs and applications are replaced.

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

from sqlalchemy import delete, select

from config import Config
from db import Application, Job, User, init_db, session_scope
from parsing.resume_parser import parse_resume
from rag.pipeline import RagPipeline
from security.auth import hash_password
from services import application_service, job_service
from services.assessment_schema import QUESTION_MCQ
from services.assessment_service import AssessmentService
from services.interview_service import InterviewService
from services.job_draft_service import rule_based_assessment, rule_based_requirements
from services.scoring import ScoringService

DEMO_EMAIL = "demo@hirevexa.local"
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


JOBS = [
    {
        "title": "Senior Full-Stack Engineer", "location": "Remote", "employment_type": "Full-time",
        "status": "open",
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
            ), 9, "interviewed", "shortlisted"),
            Candidate("Marcus Lee", "marcus@example.com", (
                "Marcus Lee\nmarcus@example.com | +1 555 0177\n\n"
                "EXPERIENCE\nBrightapps - Frontend Developer    Mar 2021 - Present\n"
                "- Built dashboards with React and JavaScript.\n- Wrote unit tests and reviewed pull requests.\n\n"
                "SKILLS\nReact, JavaScript, HTML, CSS, Git\n"
            ), 7, "interviewed"),
            Candidate("Elena Petrova", "elena@example.com", (
                "Elena Petrova\nelena@example.com\n\n"
                "EXPERIENCE\nDataline - Backend Engineer    Jun 2019 - Present\n"
                "- Python services with Flask and PostgreSQL.\n- Deployed with Docker on AWS.\n\n"
                "SKILLS\nPython, Flask, PostgreSQL, SQL, Docker, AWS\n"
            ), 8, "assessed"),
            Candidate("Tom Becker", "tom@example.com", (
                "Tom Becker\ntom@example.com\n\n"
                "EXPERIENCE\nShopline - Support Specialist    2018 - Present\n"
                "- Answered customer questions and wrote help articles.\n\n"
                "SKILLS\nCustomer support, Excel\n"
            ), 3, "applied"),
        ],
    },
    {
        "title": "Data Engineer", "location": "Berlin, Germany", "employment_type": "Full-time",
        "status": "open",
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
            ), 9, "assessed"),
            Candidate("Sam Okafor", "sam@example.com", (
                "Sam Okafor\nsam@example.com\n\n"
                "EXPERIENCE\nRetailCo - Analyst    2021 - Present\n- Weekly sales reports in Excel and SQL.\n\n"
                "SKILLS\nSQL, Excel\n"
            ), 4, "applied", "rejected"),
        ],
    },
    {
        "title": "Product Designer", "location": "London, UK", "employment_type": "Contract",
        "status": "draft",
        "description": (
            "Design clear, accessible product experiences with our engineers.\n\n"
            "Requirements:\n- A portfolio of shipped product work\n- Strong interaction design in Figma\n"
            "- Experience running user research\n"
        ),
        "candidates": [],
    },
]


def _reset_recruiter(email: str, password: str) -> str:
    with session_scope() as session:
        session.execute(delete(User).where(User.email == email))   # cascades to jobs and applications
        user = User(name="Demo Recruiter", email=email, company="Northwind Labs",
                    password_hash=hash_password(password))
        session.add(user)
        session.flush()
        return user.id


def _create_job(user_id: str, spec: dict) -> str:
    with session_scope() as session:
        job = Job(
            user_id=user_id,
            slug=job_service.new_slug(session, spec["title"]),
            title=spec["title"],
            location=spec["location"],
            employment_type=spec["employment_type"],
            description=spec["description"],
            requirements=rule_based_requirements(spec["title"], spec["description"]),
            assessment=rule_based_assessment(spec["title"], spec["description"]),
            interview_question_count=3,
            status=spec["status"],
        )
        session.add(job)
        session.flush()
        return job.id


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


def _add_candidate(job_id: str, candidate: Candidate, model: ScriptedModel, scorer: ScoringService) -> None:
    model.strength = candidate.strength
    with session_scope() as session:
        job = session.get(Job, job_id)
        questions = job.assessment["questions"]
        application = application_service.create(
            session, job, parse_resume(candidate.resume), candidate.name, candidate.email
        )
        application_id, token = application.id, application.token
    application_service.analyze(application_id, scorer)
    if candidate.progress in ("assessed", "interviewed"):
        AssessmentService(model).submit(token, _answers(questions, candidate.strength))
    if candidate.progress == "interviewed":
        interview = InterviewService(model)
        interview.start(token)
        for _ in range(3):
            interview.answer(token, "I would start by understanding the goal, then deliver in small, tested steps.")
    if candidate.stage:
        with session_scope() as session:
            session.get(Application, application_id).stage = candidate.stage


def seed(email: str = DEMO_EMAIL, password: str | None = None) -> tuple[str, str]:
    """Create (or reset) the demo account. Returns ``(email, password)``."""
    password = password or secrets.token_urlsafe(9)
    init_db()
    user_id = _reset_recruiter(email, password)
    model = ScriptedModel()
    # No embedder: the resume match uses the TF-IDF fallback, fully offline.
    scorer = ScoringService(model, RagPipeline(None))
    for spec in JOBS:
        job_id = _create_job(user_id, spec)
        for candidate in spec["candidates"]:
            _add_candidate(job_id, candidate, model, scorer)
    return email, password


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed demo data for local development.")
    parser.add_argument("--email", default=DEMO_EMAIL)
    parser.add_argument("--password", help=f"at least {Config.MIN_PASSWORD_CHARS} characters; random if omitted")
    args = parser.parse_args()
    if args.password and len(args.password) < Config.MIN_PASSWORD_CHARS:
        parser.error(f"--password must be at least {Config.MIN_PASSWORD_CHARS} characters")
    email, password = seed(args.email.lower(), args.password)
    with session_scope() as session:
        slugs = session.scalars(
            select(Job.slug).join(User, User.id == Job.user_id).where(User.email == email, Job.status == "open")
        ).all()
    print("Demo data ready.")
    print(f"  Sign in:  {email}")
    print(f"  Password: {password}")
    for slug in slugs:
        print(f"  Public job link: {Config.FRONTEND_BASE_URL}/jobs/{slug}")


if __name__ == "__main__":
    main()
