"""Recruiter chat about one resume (retrieve, then generate).

Only the resume chunks relevant to the question are placed in the prompt. That
keeps prompts short (faster, cheaper, less for a local model to get lost in)
and lets the reply name the sections it was based on.
"""
from __future__ import annotations

from parsing.text_cleaner import clean_text
from rag.pipeline import RagPipeline, rag_pipeline
from services import prompts
from services.llm_service import LLMService, llm_service

_CHAT_MAX_TOKENS = 400


class ChatService:
    def __init__(self, llm: LLMService, pipeline: RagPipeline):
        self.llm = llm
        self.pipeline = pipeline

    def answer(self, message: str, resume_text: str) -> dict:
        """Answer ``message`` about the resume.

        Returns ``{"reply", "sources", "retrieval_method"}``. Raises
        ``LLMError`` when no engine is reachable.

        The text is cleaned the same way as at upload time, so the content hash
        matches and the index built during analysis (or the previous question)
        is reused instead of re-embedding the resume.
        """
        context = self.pipeline.retrieve(clean_text(resume_text), message)
        reply = self.llm.generate_text(
            prompts.chat_prompt(message, context.text),
            system=prompts.CHAT_SYSTEM,
            max_tokens=_CHAT_MAX_TOKENS,
        )
        return {
            "reply": reply,
            "sources": context.sources,
            "retrieval_method": context.method,
        }


chat_service = ChatService(llm_service, rag_pipeline)
