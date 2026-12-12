"""Applications: creation, background resume analysis, lookups.

Creating an application is fast (the resume is already parsed text) and the
request returns at once with ``analysis_status = "pending"``. The analysis
then runs on a background thread and writes its result under ``resume``:

    summary, years_experience, links, matched_skills, missing_skills,
    semantic_score, llm_score, semantic_method, evidence

``years_experience`` and ``links`` come from the rule-based parser and are
filled in at creation; the rest stay empty until the analysis is done.
"""
from __future__ import annotations

import logging
from dataclasses import asdict

from sqlalchemy import select
from sqlalchemy.orm import Session

from config import Config
from db import Application, Job, session_scope
from db.models import ANALYSIS_DONE, ANALYSIS_FAILED, ANALYSIS_PENDING
from errors import NotFound
from parsing.resume_parser import ParsedResume, parse_resume
from services.background import background
from services.email_service import email_service
from services.scoring import ScoringService, scoring_service

logger = logging.getLogger(__name__)


def _links(parsed: ParsedResume) -> list[str]:
    """The parser's classified links as one flat list, profiles first."""
    links = parsed.links or {}
    ordered = [links.get("linkedin"), links.get("github"), links.get("portfolio"), *links.get("other", [])]
    return [link for link in ordered if link]


def create(
    session: Session, job: Job, parsed: ParsedResume, name: str, email: str, phone: str = ""
) -> Application:
    """Add an application for ``job``. Call ``schedule_analysis`` after commit."""
    application = Application(
        job_id=job.id,
        name=name,
        email=email,
        phone=phone,
        resume_text=parsed.text,
        resume={
            "summary": None,
            "years_experience": parsed.years_experience,
            "links": _links(parsed),
            "matched_skills": [],
            "missing_skills": [],
            "semantic_score": None,
            "llm_score": None,
            "semantic_method": None,
            "evidence": [],
        },
        analysis_status=ANALYSIS_PENDING,
    )
    session.add(application)
    session.flush()   # assigns id and token
    return application


def schedule_analysis(application_id: str) -> None:
    background.submit(analyze, application_id)


def resume_pending_analyses() -> int:
    """Re-queue analyses interrupted by a restart. Returns how many."""
    with session_scope() as session:
        pending = session.scalars(
            select(Application.id).where(Application.analysis_status == ANALYSIS_PENDING)
        ).all()
    for application_id in pending:
        schedule_analysis(application_id)
    return len(pending)


def analyze(application_id: str, scorer: ScoringService = scoring_service) -> None:
    """Score the stored resume against its job and save the result.

    Runs on a background thread. The database is only touched before and
    after the slow AI work, never during it. ``scorer`` is replaceable so the
    seed script can analyse without a model.
    """
    with session_scope() as session:
        application = session.get(Application, application_id)
        if application is None:
            return   # deleted while queued
        job = application.job
        resume_text = application.resume_text
        title, description, requirements = job.title, job.description, list(job.requirements)

    try:
        fit = scorer.resume_fit(parse_resume(resume_text), description, requirements, title)
    except Exception:
        logger.exception("Resume analysis failed for application %s", application_id)
        _finish(application_id, ANALYSIS_FAILED, None, {})
        return
    analysis = asdict(fit)
    score = analysis.pop("score")
    _finish(application_id, ANALYSIS_DONE, score, analysis)


def _finish(application_id: str, status: str, score: int | None, analysis: dict) -> None:
    with session_scope() as session:
        application = session.get(Application, application_id)
        if application is None:
            return
        application.analysis_status = status
        application.resume_score = score
        # A new dict, so SQLAlchemy sees the JSON column change.
        application.resume = {**application.resume, **analysis}


def by_token(session: Session, token: str) -> Application:
    """The application behind a candidate link, or 404."""
    application = session.scalars(select(Application).where(Application.token == token)).first()
    if application is None:
        raise NotFound("This application link is not valid")
    return application


def send_received_email(application_id: str) -> None:
    """Email the candidate their private link (skipped when SMTP is not set up).

    The message confirms receipt and carries the link, nothing else: scores
    and AI notes are for the recruiter only.
    """
    with session_scope() as session:
        application = session.get(Application, application_id)
        if application is None or not application.email:
            return
        to_email, name, token = application.email, application.name, application.token
        job_title = application.job.title
        company = application.job.owner.company
    employer = f" at {company}" if company else ""
    email_service.send_email_with_status(
        to_email,
        f"We received your application for {job_title}",
        f"Hi {name},\n\n"
        f"Thank you for applying for the {job_title} role{employer}.\n\n"
        "Use your private link below to complete the next steps (a short assessment "
        "and an AI interview) and to return to your application at any time:\n"
        f"{Config.FRONTEND_BASE_URL}/apply/{token}\n\n"
        "Keep this link to yourself: anyone who has it can continue your application.\n\n"
        "Best regards,\nHirevexa",
    )
