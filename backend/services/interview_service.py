"""The AI interview, stored on the application.

A candidate starts the interview from their private link and answers
``job.interview.question_count`` questions. Each answer is rated 1-10 with
feedback for the recruiter, and the next question is written from the resume,
the job and the conversation so far. State is embedded in the application
document under ``interview``:

    {"status": "active" | "completed", "question_count": 5,
     "turns": [{"question", "answer", "rating", "feedback"}],
     "current_question": "..." | None}

Guarantees:

* An answer is never lost. If the model cannot rate it, the turn is saved
  with ``rating: null``; if it cannot write the next question (or the first
  one), a stock question is used so the candidate is never stuck.
* One answer at a time. ``interview_busy_since`` is claimed with a conditional
  write before the slow model calls and released afterwards, so a double
  click or a second tab gets 409 instead of answering the same question
  twice. A claim older than ``_BUSY_EXPIRES_AFTER`` is treated as abandoned
  (the process died mid-answer) so an interview cannot stay locked forever;
  the turn itself is appended only if the transcript still has the length it
  had when the answer arrived, so a late original cannot add a second turn.

Ratings and feedback are for the recruiter. This module stores them; the
public API never returns them (see ``api/serializers.journey_view``).
"""
from __future__ import annotations

import logging
from datetime import timedelta

from config import Config
from db.documents import has_assessment, utcnow
from db.repositories import applications
from errors import Conflict
from services import application_service, prompts
from services.llm_service import LLMError, LLMService, llm_service
from services.llm_validation import validate_answer_evaluation
from services.scoring import job_text, round_half_up

logger = logging.getLogger(__name__)

STATUS_ACTIVE = "active"
STATUS_COMPLETED = "completed"

_QUESTION_MAX_TOKENS = 200
_EVALUATION_MAX_TOKENS = 300
# Two model calls per answer, each of which may try two engines.
_BUSY_EXPIRES_AFTER = timedelta(seconds=max(300.0, 4 * Config.LLM_TIMEOUT_SECONDS + 30))
_STAGES_BEFORE = ("applied", "assessed")
_STAGE_AFTER = "interviewed"
_EVALUATION_UNAVAILABLE = {
    "rating": None,
    "feedback": "Automatic evaluation was unavailable for this answer.",
}
# Asked, in order, whenever the model cannot write a question.
_FALLBACK_QUESTIONS = (
    "To start, could you walk me through your background and what interests you about this role?",
    "Could you walk me through a recent project you are proud of, and what your specific "
    "contribution was?",
    "Tell me about a difficult problem you ran into at work. How did you approach it?",
    "Describe a time you disagreed with a colleague about how to do something. What happened?",
    "What is something you learned recently that changed how you work?",
)


def interview_score(turns: list[dict]) -> int | None:
    """Mean rating scaled to 0-100; ``None`` until an answer has been rated."""
    ratings = [turn["rating"] for turn in turns if isinstance(turn.get("rating"), int)]
    return round_half_up(10 * sum(ratings) / len(ratings)) if ratings else None


class InterviewService:
    def __init__(self, llm: LLMService):
        self.llm = llm

    # ----------------------------------------------------------------- start
    def start(self, token: str) -> None:
        """Begin the interview. Calling it again while active changes nothing."""
        application, job = application_service.by_token(token, with_resume_text=True)
        if has_assessment(job) and application["assessment"] is None:
            raise Conflict("Complete the assessment before the interview", code="interview_locked")
        if application["interview"] is not None:
            if application["interview"]["status"] == STATUS_COMPLETED:
                raise Conflict("This interview is already completed", code="interview_completed")
            return
        job_context = job_text(job["description"], job["requirements"], job["title"])
        state = {
            "status": STATUS_ACTIVE,
            "question_count": job["interview_question_count"],
            "turns": [],
            "current_question": self._next_question(application["resume_text"], job_context, []),
        }
        # Conditional write: of two simultaneous starts only one creates the
        # interview; the other simply finds it started.
        applications.start_interview(application["id"], state)

    # ---------------------------------------------------------------- answer
    def answer(self, token: str, answer: str) -> None:
        """Record an answer, rate it and move to the next question."""
        application, job = application_service.by_token(token, with_resume_text=True)
        state = application["interview"]
        if state is None:
            raise Conflict("The interview has not been started", code="interview_not_started")
        if state["status"] != STATUS_ACTIVE:
            raise Conflict("This interview is already completed", code="interview_completed")
        application_id = application["id"]
        if not applications.claim_interview(application_id, utcnow() - _BUSY_EXPIRES_AFTER):
            raise Conflict("The previous answer is still being processed", code="interview_busy")

        question = state["current_question"]
        previous = state["turns"]
        exchanges = [(turn["question"], turn["answer"]) for turn in previous] + [(question, answer)]
        is_last = len(exchanges) >= state["question_count"]
        try:
            evaluation = self._evaluate(question, answer)
            next_question = None if is_last else self._next_question(
                application["resume_text"],
                job_text(job["description"], job["requirements"], job["title"]),
                exchanges,
            )
        except BaseException:
            applications.release_interview(application_id)
            raise

        turn = {"question": question, "answer": answer, **evaluation}
        # Deleted by the recruiter while the model was thinking, or an answer
        # whose lock was presumed abandoned already moved on: nothing to write.
        applications.record_interview_turn(
            application_id,
            answered_before=len(previous),
            turn=turn,
            next_question=next_question,
            status=STATUS_COMPLETED if is_last else STATUS_ACTIVE,
            score=interview_score([*previous, turn]),
            advance=(_STAGES_BEFORE, _STAGE_AFTER) if is_last else None,
        )

    # ----------------------------------------------------------------- model
    def _next_question(self, resume_text: str, job_context: str, exchanges: list[tuple[str, str]]) -> str:
        try:
            return self.llm.generate_text(
                prompts.interview_question_prompt(resume_text, exchanges, job_context),
                system=prompts.INTERVIEWER_SYSTEM,
                max_tokens=_QUESTION_MAX_TOKENS,
            )
        except LLMError as error:
            logger.warning("Interview question unavailable, using a stock question: %s", error)
            return _FALLBACK_QUESTIONS[len(exchanges) % len(_FALLBACK_QUESTIONS)]

    def _evaluate(self, question: str, answer: str) -> dict:
        """Rate an answer. A failed evaluation is reported as such, never guessed."""
        try:
            raw = self.llm.generate_json(
                prompts.answer_evaluation_prompt(question, answer),
                system=prompts.INTERVIEWER_SYSTEM,
                max_tokens=_EVALUATION_MAX_TOKENS,
            )
        except LLMError as error:
            logger.warning("Answer evaluation unavailable: %s", error)
            return dict(_EVALUATION_UNAVAILABLE)
        evaluation = validate_answer_evaluation(raw)
        if evaluation["rating"] is None and not evaluation["feedback"]:
            return dict(_EVALUATION_UNAVAILABLE)
        return evaluation


interview_service = InterviewService(llm_service)
