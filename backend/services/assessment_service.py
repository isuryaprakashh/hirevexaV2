"""The candidate's assessment: serving the questions, grading one submission.

Rules enforced here, on the server, because the browser cannot be trusted:

* The clock starts when the candidate first fetches the questions. A
  submission that arrives after ``time_limit_minutes`` plus a short grace
  period is recorded for the recruiter to see but earns no points
  (``late: true``). It is still accepted, so the candidate is not stranded
  and can go on to the interview.
* One submission only. The write is conditional, so two simultaneous
  submissions cannot both be stored; the loser gets 409.
* Multiple choice is graded exactly. Written answers are graded by the LLM
  against the recruiter's ``guidance``; when no model is reachable they stay
  ungraded (``earned: null``, "Awaiting review") and the score is computed
  from the questions that could be graded.
"""
from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

from config import Config
from db.documents import Record, has_assessment, iso, utcnow
from db.repositories import applications
from errors import Conflict, ValidationError
from services import application_service, prompts
from services.assessment_schema import QUESTION_MCQ, public_questions
from services.llm_service import LLMError, LLMService, llm_service
from services.llm_validation import validate_short_answer_grade
from services.scoring import round_half_up

logger = logging.getLogger(__name__)

AWAITING_REVIEW = "Awaiting review"
_NO_ANSWER = "No answer given."
_LATE = "Submitted after the time limit."
_GRADING_MAX_TOKENS = 200
_STAGE_BEFORE = "applied"
_STAGE_AFTER = "assessed"


def _deadline(started_at: datetime, assessment: dict) -> datetime:
    return started_at + timedelta(minutes=assessment["time_limit_minutes"])


def normalise_answers(questions: list[dict], raw: object) -> dict[str, object]:
    """Validate ``[{question_id, response}]`` -> ``{question_id: response}``.

    A multiple-choice response is the chosen option's index, a written one is
    text. ``null`` (or leaving a question out) means "not answered".
    """
    if not isinstance(raw, list):
        raise ValidationError("answers must be a list")
    by_id = {question["id"]: question for question in questions}
    responses: dict[str, object] = {}
    for item in raw:
        if not isinstance(item, dict) or not isinstance(item.get("question_id"), str):
            raise ValidationError("Each answer needs a question_id")
        question = by_id.get(item["question_id"])
        if question is None:
            raise ValidationError(f"Unknown question_id: {item['question_id'][:40]}")
        if question["id"] in responses:
            raise ValidationError(f"Question {question['id']} was answered twice")
        response = item.get("response")
        if question["type"] == QUESTION_MCQ:
            if isinstance(response, str) and response.strip().isdigit():
                response = int(response)
            valid = response is None or (
                isinstance(response, int) and not isinstance(response, bool)
                and 0 <= response < len(question["options"])
            )
            if not valid:
                raise ValidationError(f"Question {question['id']}: response must be an option index")
        else:
            if response is not None and not isinstance(response, str):
                raise ValidationError(f"Question {question['id']}: response must be text")
            if response and len(response) > Config.MAX_ANSWER_CHARS:
                raise ValidationError(
                    f"Question {question['id']}: answer is too long (max {Config.MAX_ANSWER_CHARS} characters)"
                )
            response = (response or "").strip() or None
        responses[question["id"]] = response
    return responses


class AssessmentService:
    def __init__(self, llm: LLMService):
        self.llm = llm
        # Written answers are graded side by side: the candidate is waiting.
        self._executor = ThreadPoolExecutor(max_workers=4, thread_name_prefix="grading")

    # ------------------------------------------------------------- questions
    def questions_for(self, token: str) -> dict:
        """The questions without answers; starts the clock on the first call."""
        application, job = self._open(token)
        assessment = job["assessment"]
        started_at = application["assessment_started_at"] or applications.start_assessment_clock(application["id"])
        return {
            "time_limit_minutes": assessment["time_limit_minutes"],
            "questions": public_questions(assessment),
            "started_at": iso(started_at),
            "expires_at": iso(_deadline(started_at, assessment)),
        }

    # ------------------------------------------------------------ submission
    def submit(self, token: str, raw_answers: object) -> None:
        """Grade and store the candidate's only submission."""
        now = utcnow()
        application, job = self._open(token)
        assessment = job["assessment"]
        started_at = application["assessment_started_at"]

        questions = assessment["questions"]
        responses = normalise_answers(questions, raw_answers)
        grace = timedelta(seconds=Config.ASSESSMENT_GRACE_SECONDS)
        late = started_at is not None and now > _deadline(started_at, assessment) + grace
        answers = self._grade(questions, responses, late)
        gradable = [answer for answer in answers if answer["earned"] is not None]
        gradable_points = sum(answer["points"] for answer in gradable)
        earned_points = sum(answer["earned"] for answer in gradable)
        score = round_half_up(100 * earned_points / gradable_points) if gradable_points else None
        submission = {
            "submitted_at": iso(now),
            "score": score,
            "earned_points": earned_points,
            "total_points": sum(question["points"] for question in questions),
            "late": late,
            "answers": answers,
        }

        # Conditional write: of two simultaneous submissions only one is stored.
        # The stage moves automatically only from "applied"; a stage the
        # recruiter chose is kept.
        if not applications.store_assessment(
            application["id"], submission, score, advance=((_STAGE_BEFORE,), _STAGE_AFTER)
        ):
            raise Conflict("The assessment was already submitted", code="assessment_submitted")

    @staticmethod
    def _open(token: str) -> tuple[Record, Record]:
        """``(application, job)`` when the assessment can still be taken, else 409."""
        application, job = application_service.by_token(token)
        if not has_assessment(job):
            raise Conflict("This job has no assessment", code="no_assessment")
        if application["assessment"] is not None:
            raise Conflict("The assessment was already submitted", code="assessment_submitted")
        return application, job

    # --------------------------------------------------------------- grading
    def _grade(self, questions: list[dict], responses: dict[str, object], late: bool) -> list[dict]:
        return list(self._executor.map(
            lambda question: self._grade_one(question, responses.get(question["id"]), late), questions
        ))

    def _grade_one(self, question: dict, response: object, late: bool) -> dict:
        answer = {
            "question_id": question["id"],
            "prompt": question["prompt"],
            "type": question["type"],
            "response": response,
            "correct": None,
            "earned": 0,
            "points": question["points"],
            "feedback": None,
        }
        if question["type"] == QUESTION_MCQ:
            answer["response"] = question["options"][response] if response is not None else None
            answer["correct"] = response == question["answer_index"]
            answer["earned"] = question["points"] if answer["correct"] and not late else 0
            answer["feedback"] = _LATE if late else None
        elif late:
            answer["feedback"] = _LATE
        elif response is None:
            answer["feedback"] = _NO_ANSWER
        else:
            grade = self._grade_written(question, str(response))
            if grade is None:
                answer["earned"], answer["feedback"] = None, AWAITING_REVIEW
            else:
                answer["earned"], answer["feedback"] = grade["earned"], grade["feedback"] or None
        return answer

    def _grade_written(self, question: dict, response: str) -> dict | None:
        """LLM grade for one written answer; ``None`` leaves it ungraded."""
        try:
            raw = self.llm.generate_json(
                prompts.short_answer_grading_prompt(
                    question["prompt"], question.get("guidance", ""), response, question["points"]
                ),
                system=prompts.GRADER_SYSTEM,
                max_tokens=_GRADING_MAX_TOKENS,
            )
        except LLMError as error:
            logger.warning("Written answer left ungraded, no model available: %s", error)
            return None
        return validate_short_answer_grade(raw, question["points"])


assessment_service = AssessmentService(llm_service)
