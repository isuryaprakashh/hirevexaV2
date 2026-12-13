"""Stored documents -> the JSON shapes of docs/API.md.

The families here are the privacy boundary of the product:

* recruiter views (``job_view``, ``application_summary``, ``application_detail``)
  carry everything about the recruiter's own jobs;
* public and candidate views (``public_job_view``, ``journey_view``,
  ``profile_view``, ``my_application_view``) and admin views
  (``admin_user_view``, ``admin_job_view``) are built field by field from an
  allow-list, so scores, ratings, correct answers, recruiter notes and AI
  notes cannot leak into them when a document gains a field.

Every view names its fields explicitly, so Mongo's ``_id`` never appears.
"""
from __future__ import annotations

from db.documents import Record, has_assessment, iso
from jobboard.html_text import excerpt
from services.interview_service import STATUS_ACTIVE, STATUS_COMPLETED
from services.scoring import overall_score

# Candidate-facing status of an application (docs/API.md, MyApplication).
_DECIDED_STATUS = {"shortlisted": "shortlisted", "hired": "hired", "rejected": "not_selected"}
_FINISHED_STEPS = {"done", "skipped"}


# ---------------------------------------------------------------------- users
def user_view(user: Record) -> dict:
    return {
        "id": user["id"],
        "name": user["name"],
        "email": user["email"],
        "company": user["company"],
        "role": user["role"],
        "created_at": iso(user["created_at"]),
    }


# ------------------------------------------------------------------ recruiter
def job_view(job: Record, stats: dict[str, int]) -> dict:
    return {
        "id": job["id"],
        "slug": job["slug"],
        "title": job["title"],
        "location": job["location"],
        "employment_type": job["employment_type"],
        "description": job["description"],
        "requirements": list(job["requirements"]),
        "status": job["status"],
        "assessment": job["assessment"],
        "interview": {"question_count": job["interview_question_count"]},
        "stats": stats,
        "created_at": iso(job["created_at"]),
    }


def application_summary(application: Record, job_title: str) -> dict:
    return {
        "id": application["id"],
        "job_id": application["job_id"],
        "job_title": job_title,
        "name": application["name"],
        "email": application["email"],
        "stage": application["stage"],
        "analysis_status": application["analysis_status"],
        "scores": {
            "resume": application["resume_score"],
            "assessment": application["assessment_score"],
            "interview": application["interview_score"],
            "overall": overall_score(
                application["resume_score"], application["assessment_score"], application["interview_score"]
            ),
        },
        "created_at": iso(application["created_at"]),
        "updated_at": iso(application["updated_at"]),
    }


def application_detail(application: Record, job_title: str) -> dict:
    """Summary plus the full scorecard. ``application`` must include the resume text."""
    interview = application["interview"]
    return {
        **application_summary(application, job_title),
        "phone": application["phone"],
        "token": application["token"],
        "notes": application["notes"],
        "resume": {"text": application["resume_text"], **application["resume"]},
        "assessment": application["assessment"],
        "interview": interview and {
            "status": interview["status"],
            "question_count": interview["question_count"],
            "score": application["interview_score"],
            "turns": interview["turns"],
            "current_question": interview["current_question"],
        },
    }


# --------------------------------------------------------------------- public
def public_job_view(job: Record, company: str) -> dict:
    return {
        "title": job["title"],
        "location": job["location"],
        "employment_type": job["employment_type"],
        "description": job["description"],
        "requirements": list(job["requirements"]),
        "company": company,
        "has_assessment": has_assessment(job),
        "interview_question_count": job["interview_question_count"],
    }


def public_job_card(job: Record, company: str) -> dict:
    return {
        "slug": job["slug"],
        "title": job["title"],
        "company": company,
        "location": job["location"],
        "employment_type": job["employment_type"],
        "excerpt": excerpt(job["description"]),
        "created_at": iso(job["created_at"]),
    }


def journey_steps(application: Record, job: Record) -> dict[str, str]:
    """``{application, assessment, interview}`` step states, as in ``Journey``."""
    if not has_assessment(job):
        assessment_step = "skipped"
    else:
        assessment_step = "done" if application["assessment"] is not None else "todo"
    interview = application["interview"]
    if interview is None:
        interview_step = "locked" if assessment_step == "todo" else "todo"
    else:
        interview_step = "done" if interview["status"] == STATUS_COMPLETED else STATUS_ACTIVE
    return {"application": "done", "assessment": assessment_step, "interview": interview_step}


def journey_view(application: Record, job: Record, company: str) -> dict:
    """Everything the candidate page needs, and nothing it should not see."""
    journey: dict[str, object] = {
        "candidate_name": application["name"],
        "job": {"title": job["title"], "company": company},
        "steps": journey_steps(application, job),
    }
    interview = application["interview"]
    if interview is not None:
        answered = len(interview["turns"])
        journey["interview"] = {
            "question_number": min(answered + 1, interview["question_count"]),
            "question_count": interview["question_count"],
            "current_question": interview["current_question"],
            # Question and answer only: ratings and feedback are the recruiter's.
            "turns": [{"question": turn["question"], "answer": turn["answer"]} for turn in interview["turns"]],
        }
    return journey


# ------------------------------------------------------------------ candidate
def profile_view(user: Record) -> dict:
    resume = user.get("resume")
    return {
        "name": user["name"],
        "email": user["email"],
        "phone": user.get("phone"),
        "headline": user.get("headline"),
        "location": user.get("location"),
        "resume": resume and {
            "filename": resume["filename"],
            "updated_at": iso(resume["updated_at"]),
            "skills": list(resume["skills"]),
            "years_experience": resume["years_experience"],
            "quality": resume["quality"],
        },
    }


def my_application_status(application: Record, steps: dict[str, str]) -> str:
    """The candidate's view of where an application stands (docs/API.md)."""
    decided = _DECIDED_STATUS.get(application["stage"])
    if decided:
        return decided
    return "under_review" if set(steps.values()) <= _FINISHED_STEPS else "in_progress"


def my_application_view(application: Record, job: Record, company: str) -> dict:
    """A candidate's own application. Never scores, ratings or recruiter notes."""
    steps = journey_steps(application, job)
    return {
        "token": application["token"],
        "job": {"title": job["title"], "company": company, "slug": job["slug"]},
        "applied_at": iso(application["created_at"]),
        "status": my_application_status(application, steps),
        "steps": steps,
    }


def saved_job_view(saved: Record) -> dict:
    return {
        "id": saved["id"],
        "kind": saved["kind"],
        "ref": saved["ref"],
        "title": saved["title"],
        "company": saved["company"],
        "location": saved["location"],
        "url": saved["url"],
        "saved_at": iso(saved["saved_at"]),
    }


# ---------------------------------------------------------------------- admin
def admin_user_view(user: Record, jobs_count: int, applications_count: int) -> dict:
    return {
        **user_view(user),
        "disabled": user["disabled"],
        "jobs_count": jobs_count,
        "applications_count": applications_count,
    }


def admin_job_view(job: Record, owner: Record | None, applications_count: int) -> dict:
    return {
        "id": job["id"],
        "slug": job["slug"],
        "title": job["title"],
        "company": owner["company"] if owner else "",
        "owner": owner and {"id": owner["id"], "name": owner["name"], "email": owner["email"]},
        "status": job["status"],
        "applications_count": applications_count,
        "created_at": iso(job["created_at"]),
    }
