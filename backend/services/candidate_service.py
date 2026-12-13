"""The candidate's own account: profile, saved resume, applications, saved jobs.

Everything here is about the signed-in candidate's own data. What it returns
to the API is shaped by ``api/serializers`` from allow-lists, so recruiter
material (scores, ratings, notes, AI summaries) never reaches a candidate.
"""
from __future__ import annotations

from typing import Any

from db.documents import Record, utcnow
from db.repositories import applications, jobs, saved_jobs, users
from errors import NotFound
from parsing.resume_parser import ParsedResume, parse_resume
from services import resume_quality


def profile(user_id: str) -> Record:
    """The candidate's user document (the saved resume text left out)."""
    user = users.get(user_id)
    if user is None:
        raise NotFound("User not found")
    return user


def update_profile(user_id: str, fields: dict[str, Any]) -> Record:
    return users.update(user_id, fields) if fields else profile(user_id)


def save_resume(user_id: str, parsed: ParsedResume, filename: str) -> Record:
    """Store the resume text with its parsed facts and a fresh quality report."""
    return users.update(user_id, {"resume": {
        "filename": filename,
        "text": parsed.text,
        "updated_at": utcnow(),
        "skills": parsed.skills,
        "years_experience": parsed.years_experience,
        "quality": resume_quality.analyze_parsed(parsed),
    }})


def delete_resume(user_id: str) -> Record:
    return users.update(user_id, {"resume": None})


def saved_resume(user_id: str) -> ParsedResume | None:
    """The saved resume, parsed, or ``None`` when there is none."""
    user = users.get(user_id, with_resume_text=True)
    resume = (user or {}).get("resume")
    return parse_resume(resume["text"]) if resume else None


def my_applications(user_id: str) -> list[tuple[Record, Record, str]]:
    """``(application, job, company)`` for each linked application, newest first.

    An application whose job was deleted is left out: it no longer exists
    for anyone.
    """
    linked = applications.list_for_candidate(user_id)
    job_by_id = jobs.by_ids(application["job_id"] for application in linked)
    owners = users.by_ids(job["user_id"] for job in job_by_id.values())
    result = []
    for application in linked:
        job = job_by_id.get(application["job_id"])
        if job is not None:
            owner = owners.get(job["user_id"])
            result.append((application, job, owner["company"] if owner else ""))
    return result


def save_job(user_id: str, kind: str, ref: str, fields: dict[str, Any]) -> tuple[Record, bool]:
    return saved_jobs.save(user_id, kind, ref, fields)


def list_saved_jobs(user_id: str) -> list[Record]:
    return saved_jobs.list_for_user(user_id)


def delete_saved_job(user_id: str, saved_id: str) -> None:
    if not saved_jobs.delete(saved_id, user_id):
        raise NotFound("Saved job not found")
