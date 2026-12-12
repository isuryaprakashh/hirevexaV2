"""Text embeddings: turn text into vectors whose cosine reflects meaning.

Design points

* A DEDICATED embedding model is used (``nomic-embed-text`` on Ollama or
  ``gemini-embedding-001`` on Gemini), never the chat model. Chat models
  produce poor, slow embeddings.
* Documents and queries are embedded differently. Retrieval models are trained
  with a task marker ("this is a passage" / "this is a question"); using it
  makes matching requirement -> resume evidence noticeably sharper.
* Everything is batched (one HTTP call for all chunks of a resume) and cached
  by content hash, so identical text is never embedded twice.

``build_embedder()`` returns ``None`` when the configured provider cannot be
used at all; callers then fall back to TF-IDF. A provider that is configured
but unreachable raises ``EmbeddingError`` at call time, with the same fallback.
"""
from __future__ import annotations

import hashlib
import logging
import threading
from collections import OrderedDict
from typing import Protocol

import requests

from config import Config

logger = logging.getLogger(__name__)

Vector = list[float]

DEFAULT_OLLAMA_EMBEDDING_MODEL = "nomic-embed-text"
DEFAULT_GEMINI_EMBEDDING_MODEL = "gemini-embedding-001"
_CONNECT_TIMEOUT_SECONDS = 3.05
# Texts per provider request. Keeps single requests small enough for local
# models and within Gemini's per-request batch limit.
_BATCH_SIZE = 64


class EmbeddingError(RuntimeError):
    """The embedding provider could not produce vectors."""


class Embedder(Protocol):
    """Anything that can embed documents and queries."""

    name: str

    def embed_documents(self, texts: list[str]) -> list[Vector]: ...

    def embed_queries(self, texts: list[str]) -> list[Vector]: ...


class OllamaEmbedder:
    """Embeddings from a local Ollama server.

    Uses the batch endpoint ``POST /api/embed`` and falls back to the legacy
    one-text-per-call ``POST /api/embeddings`` on servers too old to have it.
    """

    def __init__(
        self,
        base_url: str,
        model: str,
        timeout: float,
        session: requests.Session | None = None,
    ):
        self.base_url = base_url.rstrip("/")
        self.model = model
        self.name = f"ollama:{model}"
        self._timeout = (_CONNECT_TIMEOUT_SECONDS, timeout)
        self._session = session or requests.Session()   # reuses the TCP connection
        self._use_legacy_endpoint = False
        # nomic-embed-text was trained with these task prefixes and expects them.
        uses_prefixes = "nomic" in model.lower()
        self._document_prefix = "search_document: " if uses_prefixes else ""
        self._query_prefix = "search_query: " if uses_prefixes else ""

    def embed_documents(self, texts: list[str]) -> list[Vector]:
        return self._embed([self._document_prefix + text for text in texts])

    def embed_queries(self, texts: list[str]) -> list[Vector]:
        return self._embed([self._query_prefix + text for text in texts])

    def _embed(self, inputs: list[str]) -> list[Vector]:
        if not inputs:
            return []
        try:
            if not self._use_legacy_endpoint:
                vectors = self._embed_batch(inputs)
                if vectors is not None:
                    return vectors
                self._use_legacy_endpoint = True
            return [self._embed_legacy(text) for text in inputs]
        except requests.RequestException as error:
            raise EmbeddingError(f"Ollama embedding request failed: {error}") from error

    def _embed_batch(self, inputs: list[str]) -> list[Vector] | None:
        """Batch call. Returns ``None`` when the endpoint itself does not exist."""
        response = self._session.post(
            f"{self.base_url}/api/embed",
            json={"model": self.model, "input": inputs},
            timeout=self._timeout,
        )
        if response.status_code == 404:
            # Ollama answers 404 both for "no such endpoint" (old server) and
            # for "no such model". Only the first should trigger the fallback.
            if "model" in response.text.lower():
                raise EmbeddingError(
                    f"Embedding model '{self.model}' is not installed in Ollama. "
                    f"Run: ollama pull {self.model}"
                )
            return None
        response.raise_for_status()
        vectors = response.json().get("embeddings")
        if not isinstance(vectors, list) or len(vectors) != len(inputs):
            raise EmbeddingError("Ollama returned an unexpected embedding payload")
        return vectors

    def _embed_legacy(self, text: str) -> Vector:
        response = self._session.post(
            f"{self.base_url}/api/embeddings",
            json={"model": self.model, "prompt": text},
            timeout=self._timeout,
        )
        if response.status_code == 404:
            raise EmbeddingError(
                f"Ollama has no embedding endpoint or model '{self.model}'. "
                f"Run: ollama pull {self.model}"
            )
        response.raise_for_status()
        vector = response.json().get("embedding")
        if not isinstance(vector, list) or not vector:
            raise EmbeddingError("Ollama returned an unexpected embedding payload")
        return vector


class GeminiEmbedder:
    """Embeddings from the Gemini API through the ``google-genai`` SDK.

    The SDK is imported lazily so the backend runs without it. ``task_type``
    tells the model whether a text is a stored passage or a search query, and
    ``output_dimensionality`` asks for shorter vectors (768 is plenty for
    resumes and keeps the in-memory index small).
    """

    def __init__(self, api_key: str, model: str, dimensions: int, timeout: float):
        self.model = model
        self.name = f"gemini:{model}:{dimensions}"
        self._api_key = api_key
        self._dimensions = dimensions
        self._timeout_ms = int(timeout * 1000)
        self._client = None
        self._types = None
        self._lock = threading.Lock()

    def _ensure_client(self):
        with self._lock:
            if self._client is None:
                try:
                    from google import genai
                    from google.genai import types
                except ImportError as error:
                    raise EmbeddingError(
                        "EMBEDDING_PROVIDER=gemini needs the google-genai package "
                        "(pip install google-genai)"
                    ) from error
                self._types = types
                self._client = genai.Client(
                    api_key=self._api_key,
                    http_options=types.HttpOptions(timeout=self._timeout_ms),
                )
        return self._client

    def embed_documents(self, texts: list[str]) -> list[Vector]:
        return self._embed(texts, "RETRIEVAL_DOCUMENT")

    def embed_queries(self, texts: list[str]) -> list[Vector]:
        return self._embed(texts, "RETRIEVAL_QUERY")

    def _embed(self, texts: list[str], task_type: str) -> list[Vector]:
        if not texts:
            return []
        client = self._ensure_client()
        try:
            result = client.models.embed_content(
                model=self.model,
                contents=texts,
                config=self._types.EmbedContentConfig(
                    task_type=task_type,
                    output_dimensionality=self._dimensions,
                ),
            )
        except Exception as error:   # the SDK raises several unrelated error types
            raise EmbeddingError(f"Gemini embedding request failed: {error}") from error
        embeddings = result.embeddings or []
        if len(embeddings) != len(texts):
            raise EmbeddingError("Gemini returned an unexpected number of embeddings")
        return [list(item.values or []) for item in embeddings]


class CachingEmbedder:
    """Adds a content-hash LRU cache and batching in front of any embedder.

    The cache key is sha256(provider name + kind + text), so the same text
    embedded as a document and as a query, or by two different models, never
    collides. Within one call duplicate texts are embedded once.
    """

    def __init__(self, inner: Embedder, max_entries: int, batch_size: int = _BATCH_SIZE):
        self.inner = inner
        self.name = inner.name
        self._max_entries = max(1, max_entries)
        self._batch_size = max(1, batch_size)
        self._cache: OrderedDict[str, Vector] = OrderedDict()
        self._lock = threading.Lock()
        self.hits = 0
        self.misses = 0

    def embed_documents(self, texts: list[str]) -> list[Vector]:
        return self._embed(texts, "document")

    def embed_queries(self, texts: list[str]) -> list[Vector]:
        return self._embed(texts, "query")

    def _key(self, kind: str, text: str) -> str:
        return hashlib.sha256(f"{self.name}\x00{kind}\x00{text}".encode("utf-8")).hexdigest()

    def _embed(self, texts: list[str], kind: str) -> list[Vector]:
        keys = [self._key(kind, text) for text in texts]
        resolved: dict[str, Vector] = {}
        missing: dict[str, str] = {}   # key -> text, de-duplicated, ordered
        with self._lock:
            for key, text in zip(keys, texts):
                if key in self._cache:
                    self._cache.move_to_end(key)
                    resolved[key] = self._cache[key]
                    self.hits += 1
                elif key not in missing:
                    missing[key] = text
                    self.misses += 1

        if missing:
            embed = self.inner.embed_documents if kind == "document" else self.inner.embed_queries
            missing_keys, missing_texts = list(missing), list(missing.values())
            for start in range(0, len(missing_texts), self._batch_size):
                batch_keys = missing_keys[start:start + self._batch_size]
                vectors = embed(missing_texts[start:start + self._batch_size])
                if len(vectors) != len(batch_keys):
                    raise EmbeddingError("Embedder returned a different number of vectors than texts")
                resolved.update(zip(batch_keys, vectors))
            with self._lock:
                for key in missing_keys:
                    self._cache[key] = resolved[key]
                    self._cache.move_to_end(key)
                while len(self._cache) > self._max_entries:
                    self._cache.popitem(last=False)

        return [resolved[key] for key in keys]


def build_embedder() -> CachingEmbedder | None:
    """Create the embedder selected by ``EMBEDDING_PROVIDER`` (or ``None``)."""
    provider = Config.EMBEDDING_PROVIDER
    if provider == "gemini":
        if not Config.GEMINI_API_KEY:
            logger.warning(
                "EMBEDDING_PROVIDER=gemini but no GEMINI_API_KEY/GOOGLE_API_KEY is set; "
                "semantic scoring will use the TF-IDF fallback."
            )
            return None
        inner: Embedder = GeminiEmbedder(
            api_key=Config.GEMINI_API_KEY,
            model=Config.EMBEDDING_MODEL or DEFAULT_GEMINI_EMBEDDING_MODEL,
            dimensions=Config.EMBEDDING_DIMENSIONS,
            timeout=Config.EMBEDDING_TIMEOUT_SECONDS,
        )
    else:
        if provider != "ollama":
            logger.warning("Unknown EMBEDDING_PROVIDER=%r; using ollama.", provider)
        inner = OllamaEmbedder(
            base_url=Config.OLLAMA_URL,
            model=Config.EMBEDDING_MODEL or DEFAULT_OLLAMA_EMBEDDING_MODEL,
            timeout=Config.EMBEDDING_TIMEOUT_SECONDS,
        )
    logger.info("Embeddings: %s", inner.name)
    return CachingEmbedder(inner, max_entries=Config.EMBEDDING_CACHE_SIZE)
