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

from config import Config
from db.documents import ANALYSIS_DONE, ANALYSIS_FAILED, Record
from db.repositories import DuplicateError, applications, jobs, users
from errors import Conflict, NotFound
from parsing.resume_parser import ParsedResume, parse_resume
from services.background import background
from services.email_service import email_service
from services.scoring import ScoringService, scoring_service

logger = logging.getLogger(__name__)

_ALREADY_APPLIED = (
    "An application with this email already exists for this job. "
    "Use the link from your confirmation to continue."
)


def _links(parsed: ParsedResume) -> list[str]:
    """The parser's classified links as one flat list, profiles first."""
    links = parsed.links or {}
    ordered = [links.get("linkedin"), links.get("github"), links.get("portfolio"), *links.get("other", [])]
    return [link for link in ordered if link]


def create(
    job: Record,
    parsed: ParsedResume,
    name: str,
    email: str,
    phone: str = "",
    *,
    candidate_user_id: str | None = None,
    unique_email: bool = True,
) -> Record:
    """Add an application for ``job``. Call ``schedule_analysis`` afterwards.

    With ``unique_email`` (the public apply route) a second application from
    the same address or the same candidate account is refused with 409
    ``already_applied``; the unique index makes that hold under races too. A
    recruiter adding candidates by hand passes ``unique_email=False``.
    """
    if unique_email and applications.exists_for_job(
        job["id"], email=email, candidate_user_id=candidate_user_id
    ):
        raise Conflict(_ALREADY_APPLIED, code="already_applied")
    try:
        return applications.create(
            job_id=job["id"],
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
            candidate_user_id=candidate_user_id,
            unique_email=unique_email,
        )
    except DuplicateError:
        raise Conflict(_ALREADY_APPLIED, code="already_applied") from None


def schedule_analysis(application_id: str) -> None:
    background.submit(analyze, application_id)


def resume_pending_analyses() -> int:
    """Re-queue analyses interrupted by a restart. Returns how many."""
    pending = applications.pending_analysis_ids()
    for application_id in pending:
        schedule_analysis(application_id)
    return len(pending)


def analyze(application_id: str, scorer: ScoringService = scoring_service) -> None:
    """Score the stored resume against its job and save the result.

    Runs on a background thread. ``scorer`` is replaceable so the seed script
    can analyse without a model.
    """
    application = applications.get(application_id)
    job = jobs.get(application["job_id"]) if application else None
    if job is None:
        return   # deleted while queued
    try:
        fit = scorer.resume_fit(
            parse_resume(application["resume_text"]), job["description"], list(job["requirements"]), job["title"]
        )
    except Exception:
        logger.exception("Resume analysis failed for application %s", application_id)
        applications.finish_analysis(application_id, ANALYSIS_FAILED, None, {})
        return
    analysis = asdict(fit)
    score = analysis.pop("score")
    applications.finish_analysis(application_id, ANALYSIS_DONE, score, analysis)


def by_token(token: str, *, with_resume_text: bool = False) -> tuple[Record, Record]:
    """``(application, job)`` behind a candidate link, or 404."""
    application = applications.by_token(token, with_resume_text=with_resume_text)
    job = jobs.get(application["job_id"]) if application else None
    if job is None:
        raise NotFound("This application link is not valid")
    return application, job


def company_of(job: Record) -> str:
    owner = users.get(job["user_id"])
    return owner["company"] if owner else ""


def send_received_email(application_id: str) -> None:
    """Email the candidate their private link (skipped when SMTP is not set up).

    The message confirms receipt and carries the link, nothing else: scores
    and AI notes are for the recruiter only.
    """
    application = applications.get(application_id, with_resume_text=False)
    if application is None or not application["email"]:
        return
    job = jobs.get(application["job_id"])
    if job is None:
        return
    name, job_title, company = application["name"], job["title"], company_of(job)
    employer = f" at {company}" if company else ""
    email_service.send_email_with_status(
        application["email"],
        f"We received your application for {job_title}",
        f"Hi {name},\n\n"
        f"Thank you for applying for the {job_title} role{employer}.\n\n"
        "Use your private link below to complete the next steps (a short assessment "
        "and an AI interview) and to return to your application at any time:\n"
        f"{Config.FRONTEND_BASE_URL}/apply/{application['token']}\n\n"
        "Keep this link to yourself: anyone who has it can continue your application.\n\n"
        "Best regards,\nHirevexa",
    )
