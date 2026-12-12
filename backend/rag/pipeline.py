"""The RAG pipeline: parse -> chunk -> embed -> store -> retrieve -> generate.

Two things are built on the same per-resume index:

1. ``score_match``  - how well a resume covers a job description. The job
   description is split into requirement lines; each requirement is embedded
   as a query and matched to its best resume chunk; the calibrated average is
   the semantic score. The per-requirement evidence is returned so the number
   can be explained.
2. ``retrieve``     - the few chunks relevant to a recruiter's question, used
   as the only resume context in the chat prompt.

Generation (the LLM call) lives in ``services/``; this module stops at
"here is the evidence". When embeddings are unavailable both operations
degrade to an honest, labelled fallback instead of inventing numbers.
"""
from __future__ import annotations

import hashlib
import logging
import re
import time
from dataclasses import dataclass, field

from config import Config
from nlp.tfidf_matcher import tfidf_cosine
from parsing.resume_parser import HEADER_SECTION, ParsedResume, parse_resume
from rag.chunker import Chunk, chunk_sections
from rag.embeddings import Embedder, EmbeddingError, build_embedder
from rag.vector_store import IndexCache, VectorIndex

logger = logging.getLogger(__name__)

METHOD_EMBEDDINGS = "embeddings"
METHOD_TFIDF = "tfidf"
METHOD_FULL_TEXT = "full_text"

_BULLET_PREFIX_RE = re.compile(r"^\s*(?:[-*\u2022]+|\d{1,2}[.)])\s*")
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?;])\s+")
# Lines of a job description that are labels, not requirements.
_JD_LABEL_RE = re.compile(
    r"^(?:job (?:title|description|summary)|requirements?|responsibilities|qualifications|"
    r"(?:required|preferred|key|technical) (?:skills|qualifications)|must[- ]haves?|"
    r"nice[- ]to[- ]haves?|about (?:us|the (?:role|company|job|team))|what you(?:'ll| will) do|"
    r"what we(?:'re| are) looking for|who you are|benefits|perks|overview|skills|"
    r"role|location|salary|compensation)\s*:?\s*$",
    re.IGNORECASE,
)
_MIN_REQUIREMENT_CHARS = 12
_MAX_REQUIREMENT_CHARS = 300
_EVIDENCE_PREVIEW_CHARS = 200
# After an embedding failure, skip new attempts for this long. Without it every
# request would first wait for the same connection error before falling back.
_RETRY_AFTER_FAILURE_SECONDS = 30.0


@dataclass(frozen=True)
class MatchResult:
    """Outcome of scoring a resume against a job description."""

    score: int | None                 # 0-100, or None when nothing could be computed
    method: str | None                # "embeddings" | "tfidf" | None
    breakdown: list[dict[str, object]] = field(default_factory=list)


@dataclass(frozen=True)
class RetrievedContext:
    """Resume context selected for one chat question."""

    text: str
    sources: list[str]                # section labels, in reading order
    method: str                       # "embeddings" | "full_text"


def text_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def calibrate(similarity: float, floor: float, ceiling: float) -> float:
    """Map a cosine similarity to coverage in 0..1.

    Linear between ``floor`` (-> 0) and ``ceiling`` (-> 1), clamped outside.
    The old formula (cos + 1) / 2 mapped the realistic cosine range to roughly
    70-90 for every resume; stretching the band that actually occurs is what
    lets good and poor matches land far apart. The bounds are heuristics that
    live in ``config.py``.
    """
    if ceiling <= floor:
        return 1.0 if similarity >= ceiling else 0.0
    return min(1.0, max(0.0, (similarity - floor) / (ceiling - floor)))


def split_requirements(job_description: str, limit: int = Config.RAG_MAX_REQUIREMENTS) -> list[str]:
    """Break a job description into individual requirement statements.

    One line or bullet is one requirement; long paragraphs are split into
    sentences. Headings, very short fragments and duplicates are dropped. If
    nothing usable remains the whole text is used as a single requirement.
    """
    requirements: dict[str, str] = {}
    for line in job_description.replace("\r", "\n").split("\n"):
        line = _BULLET_PREFIX_RE.sub("", line).strip()
        if not line or _JD_LABEL_RE.match(line):
            continue
        parts = [line] if len(line) <= _MAX_REQUIREMENT_CHARS else _SENTENCE_SPLIT_RE.split(line)
        for part in parts:
            part = part.strip()[:_MAX_REQUIREMENT_CHARS]
            if len(part) >= _MIN_REQUIREMENT_CHARS and len(part.split()) >= 2:
                requirements.setdefault(part.lower(), part)
    if not requirements:
        fallback = " ".join(job_description.split())[:_MAX_REQUIREMENT_CHARS * 3]
        return [fallback] if fallback else []
    return list(requirements.values())[:limit]


class RagPipeline:
    """Indexes resumes and answers "how well does it match" / "what is relevant"."""

    def __init__(self, embedder: Embedder | None, index_cache_size: int = Config.RAG_INDEX_CACHE_SIZE):
        self.embedder = embedder
        self._indexes: IndexCache[VectorIndex[Chunk]] = IndexCache(index_cache_size)
        self._paused_until = 0.0   # time.monotonic() before which embeddings are skipped

    def _embed(self, kind: str, texts: list[str]) -> list[list[float]]:
        """Embed through the provider, pausing attempts briefly after a failure."""
        if self.embedder is None:
            raise EmbeddingError("No embedding provider is configured")
        if time.monotonic() < self._paused_until:
            raise EmbeddingError("embedding provider failed moments ago; not retried yet")
        embed = self.embedder.embed_documents if kind == "document" else self.embedder.embed_queries
        try:
            return embed(texts)
        except EmbeddingError:
            self._paused_until = time.monotonic() + _RETRY_AFTER_FAILURE_SECONDS
            raise

    # ----------------------------------------------------------------- index
    def index_resume(self, resume_text: str, parsed: ParsedResume | None = None) -> VectorIndex[Chunk]:
        """Chunk + embed + store a resume, or return the cached index.

        Raises ``EmbeddingError`` when no embedder is configured or reachable.
        """
        if self.embedder is None:
            raise EmbeddingError("No embedding provider is configured")
        key = f"{self.embedder.name}:{text_hash(resume_text)}"

        def build() -> VectorIndex[Chunk]:
            resume = parsed or parse_resume(resume_text)
            chunks = chunk_sections(
                resume.sections, Config.RAG_CHUNK_SIZE, Config.RAG_CHUNK_OVERLAP
            )
            vectors = self._embed("document", [chunk.embedding_text for chunk in chunks])
            return VectorIndex(chunks, vectors)

        return self._indexes.get_or_build(key, build)

    # ----------------------------------------------------------------- score
    def score_match(
        self, resume_text: str, job_description: str, parsed: ParsedResume | None = None
    ) -> MatchResult:
        """Semantic match score of a resume against a job description.

        No job description means no semantic score: ``MatchResult(None, None)``.
        """
        requirements = split_requirements(job_description or "")
        if not resume_text.strip() or not requirements:
            return MatchResult(score=None, method=None)
        try:
            return self._score_with_embeddings(resume_text, requirements, parsed)
        except EmbeddingError as error:
            logger.warning("Embeddings unavailable (%s); scoring with TF-IDF.", error)
        similarity = tfidf_cosine(resume_text, job_description)
        coverage = calibrate(
            similarity, Config.TFIDF_SIMILARITY_FLOOR, Config.TFIDF_SIMILARITY_CEILING
        )
        return MatchResult(score=round(coverage * 100), method=METHOD_TFIDF)

    def _score_with_embeddings(
        self, resume_text: str, requirements: list[str], parsed: ParsedResume | None
    ) -> MatchResult:
        index = self.index_resume(resume_text, parsed)
        if len(index) == 0:
            raise EmbeddingError("Resume produced no chunks to embed")
        query_vectors = self._embed("query", requirements)
        breakdown: list[dict[str, object]] = []
        total = 0.0
        for requirement, (chunk, similarity) in zip(requirements, index.best_matches(query_vectors)):
            coverage = calibrate(
                similarity, Config.RAG_SIMILARITY_FLOOR, Config.RAG_SIMILARITY_CEILING
            )
            total += coverage
            breakdown.append({
                "requirement": requirement,
                "section": chunk.label,
                "similarity": round(similarity, 3),
                "coverage": round(coverage * 100),
                "evidence": chunk.text[:_EVIDENCE_PREVIEW_CHARS],
            })
        # Every requirement weighs the same; the score is their mean coverage.
        return MatchResult(
            score=round(100 * total / len(requirements)),
            method=METHOD_EMBEDDINGS,
            breakdown=breakdown,
        )

    # -------------------------------------------------------------- retrieve
    def retrieve(self, resume_text: str, question: str, k: int | None = None) -> RetrievedContext:
        """Pick the ``k`` (default ``RAG_TOP_K``) resume chunks most relevant to ``question``.

        The header/contact chunk is always included: questions such as "who is
        this?" or "how do I reach them?" rarely resemble it semantically.
        Chunks are returned in document order so the context reads naturally.
        Without embeddings the (truncated) full text is returned instead.
        """
        try:
            index = self.index_resume(resume_text)
            if len(index) == 0:
                raise EmbeddingError("Resume produced no chunks to embed")
            query_vector = self._embed("query", [question])[0]
        except EmbeddingError as error:
            logger.warning("Embeddings unavailable (%s); chatting over the full resume.", error)
            return RetrievedContext(
                text=resume_text[:Config.MAX_PROMPT_RESUME_CHARS],
                sources=[],
                method=METHOD_FULL_TEXT,
            )

        selected = {
            chunk.index: chunk
            for chunk, _ in index.search(query_vector, k or Config.RAG_TOP_K)
        }
        header = next((c for c in index.items if c.section == HEADER_SECTION), None)
        if header is not None:
            selected.setdefault(header.index, header)
        ordered = [selected[i] for i in sorted(selected)]
        return RetrievedContext(
            text="\n\n".join(f"[{chunk.label}]\n{chunk.text}" for chunk in ordered),
            sources=list(dict.fromkeys(chunk.label for chunk in ordered)),
            method=METHOD_EMBEDDINGS,
        )


# Shared instance used by the services. Building it performs no network call.
rag_pipeline = RagPipeline(build_embedder())
