"""A small in-memory vector store.

A resume produces a handful of chunks, so a real vector database would be all
overhead. ``VectorIndex`` holds the chunks of ONE document with their vectors
L2-normalised at build time; cosine similarity is then a plain dot product.
NumPy is used when installed (one matrix multiply per search) with a
pure-Python fallback that gives the same results.

``IndexCache`` keeps recently used indexes keyed by a hash of the resume text.
The frontend sends the full resume text with every chat message; the hash
lookup is what makes the second and later questions free of re-embedding.
"""
from __future__ import annotations

import math
import threading
from collections import OrderedDict
from typing import Callable, Generic, Sequence, TypeVar

try:
    import numpy as np
except ImportError:   # NumPy is an optimisation, not a requirement
    np = None

T = TypeVar("T")
Vector = Sequence[float]


def normalise(vector: Vector) -> list[float]:
    """Scale a vector to unit length (zero vectors stay zero)."""
    norm = math.sqrt(sum(value * value for value in vector))
    if norm == 0.0:
        return [0.0 for _ in vector]
    return [value / norm for value in vector]


class VectorIndex(Generic[T]):
    """Immutable set of items with unit vectors, searchable by cosine."""

    def __init__(self, items: Sequence[T], vectors: Sequence[Vector]):
        if len(items) != len(vectors):
            raise ValueError("items and vectors must have the same length")
        if len({len(vector) for vector in vectors}) > 1:
            raise ValueError("all vectors must have the same dimension")
        self.items: list[T] = list(items)
        self._rows: list[list[float]] = [normalise(vector) for vector in vectors]
        self._matrix = np.asarray(self._rows, dtype=np.float32) if np is not None and self._rows else None

    def __len__(self) -> int:
        return len(self.items)

    def similarities(self, queries: Sequence[Vector]) -> list[list[float]]:
        """Cosine of every query against every item: ``result[query][item]``."""
        if not self.items or not queries:
            return [[] for _ in queries]
        unit_queries = [normalise(query) for query in queries]
        if any(len(query) != len(self._rows[0]) for query in unit_queries):
            raise ValueError("query dimension does not match the index")
        if self._matrix is not None:
            return (np.asarray(unit_queries, dtype=np.float32) @ self._matrix.T).tolist()
        return [
            [sum(a * b for a, b in zip(query, row)) for row in self._rows]
            for query in unit_queries
        ]

    def search(self, query: Vector, k: int) -> list[tuple[T, float]]:
        """The ``k`` items most similar to ``query``, best first."""
        scores = self.similarities([query])[0]
        ranked = sorted(range(len(scores)), key=lambda i: scores[i], reverse=True)
        return [(self.items[i], scores[i]) for i in ranked[:max(0, k)]]

    def best_matches(self, queries: Sequence[Vector]) -> list[tuple[T, float]]:
        """For each query, its single best item and score (batched)."""
        results: list[tuple[T, float]] = []
        for scores in self.similarities(queries):
            best = max(range(len(scores)), key=lambda i: scores[i])
            results.append((self.items[best], scores[best]))
        return results


class IndexCache(Generic[T]):
    """Thread-safe LRU cache of built indexes, keyed by a content hash."""

    def __init__(self, max_entries: int):
        self._max_entries = max(1, max_entries)
        self._entries: OrderedDict[str, T] = OrderedDict()
        self._lock = threading.Lock()

    def __len__(self) -> int:
        return len(self._entries)

    def get_or_build(self, key: str, build: Callable[[], T]) -> T:
        """Return the cached value for ``key`` or build, store and return it.

        ``build`` runs outside the lock because it performs network calls; two
        simultaneous first requests for the same resume may both build, which
        is harmless (the embedding cache absorbs the duplicate work).
        """
        with self._lock:
            if key in self._entries:
                self._entries.move_to_end(key)
                return self._entries[key]
        value = build()
        with self._lock:
            self._entries[key] = value
            self._entries.move_to_end(key)
            while len(self._entries) > self._max_entries:
                self._entries.popitem(last=False)
        return value
