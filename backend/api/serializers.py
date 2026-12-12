"""Database rows -> the JSON shapes of docs/API.md.

Two families live here, and the split is the privacy boundary of the product:

* recruiter views (``job_view``, ``application_summary``, ``application_detail``)
  carry everything, and
* public views (``public_job_view``, ``journey_view``) are built field by
  field from an allow-list, so scores, ratings, correct answers and AI notes
  cannot leak into them by accident when a model gains a column.
"""
from __future__ import annotations

from db import Application, Job, User
from db.models import iso
from jobboard.html_text import excerpt
from services.interview_service import STATUS_ACTIVE, STATUS_COMPLETED
from services.scoring import overall_score

# ------------------------------------------------------------------ recruiter
def user_view(user: User) -> dict:
    return {"id": user.id, "name": user.name, "email": user.email, "company": user.company}


def job_view(job: Job, stats: dict[str, int]) -> dict:
    return {
        "id": job.id,
        "slug": job.slug,
        "title": job.title,
        "location": job.location,
        "employment_type": job.employment_type,
        "description": job.description,
        "requirements": list(job.requirements),
        "status": job.status,
        "assessment": job.assessment,
        "interview": {"question_count": job.interview_question_count},
        "stats": stats,
        "created_at": iso(job.created_at),
    }


def application_summary(application: Application, job_title: str) -> dict:
    return {
        "id": application.id,
        "job_id": application.job_id,
        "job_title": job_title,
        "name": application.name,
        "email": application.email,
        "stage": application.stage,
        "analysis_status": application.analysis_status,
        "scores": {
            "resume": application.resume_score,
            "assessment": application.assessment_score,
            "interview": application.interview_score,
            "overall": overall_score(
                application.resume_score, application.assessment_score, application.interview_score
            ),
        },
        "created_at": iso(application.created_at),
        "updated_at": iso(application.updated_at),
    }


def application_detail(application: Application, job_title: str) -> dict:
    """Summary plus the full scorecard. Loads the resume text: call in a session."""
    interview = application.interview
    return {
        **application_summary(application, job_title),
        "phone": application.phone,
        "token": application.token,
        "notes": application.notes,
        "resume": {"text": application.resume_text, **application.resume},
        "assessment": application.assessment,
        "interview": interview and {
            "status": interview["status"],
            "question_count": interview["question_count"],
            "score": application.interview_score,
            "turns": interview["turns"],
            "current_question": interview["current_question"],
        },
    }


# --------------------------------------------------------------------- public
def public_job_view(job: Job, company: str) -> dict:
    return {
        "title": job.title,
        "location": job.location,
        "employment_type": job.employment_type,
        "description": job.description,
        "requirements": list(job.requirements),
        "company": company,
        "has_assessment": job.has_assessment,
        "interview_question_count": job.interview_question_count,
    }


def public_job_card(job: Job, company: str) -> dict:
    return {
        "slug": job.slug,
        "title": job.title,
        "company": company,
        "location": job.location,
        "employment_type": job.employment_type,
        "excerpt": excerpt(job.description),
        "created_at": iso(job.created_at),
    }


def journey_view(application: Application, job: Job, company: str) -> dict:
    """Everything the candidate page needs, and nothing it should not see."""
    if not job.has_assessment:
        assessment_step = "skipped"
    else:
        assessment_step = "done" if application.assessment is not None else "todo"

    interview = application.interview
    if interview is None:
        interview_step = "locked" if assessment_step == "todo" else "todo"
    else:
        interview_step = "done" if interview["status"] == STATUS_COMPLETED else STATUS_ACTIVE

    journey: dict[str, object] = {
        "candidate_name": application.name,
        "job": {"title": job.title, "company": company},
        "steps": {"application": "done", "assessment": assessment_step, "interview": interview_step},
    }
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
