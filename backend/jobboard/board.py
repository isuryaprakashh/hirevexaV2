"""The public live job board: merge, de-duplicate, search, paginate.

All of it happens in memory over the cached feeds (a few hundred listings),
so a search never causes provider traffic.
"""
from __future__ import annotations

import re
import threading

from config import Config
from jobboard.cache import FeedCache, FeedSnapshot
from jobboard.models import LiveJob
from jobboard.providers import enabled_providers

_NON_WORD_RE = re.compile(r"[^a-z0-9]+")


def _normalise(text: str) -> str:
    return _NON_WORD_RE.sub(" ", text.lower()).strip()


def merge(snapshots: list[FeedSnapshot]) -> list[LiveJob]:
    """All listings, newest first, with cross-posted duplicates removed.

    Employers post the same opening on several boards. Two listings with the
    same normalised title and company are one job; the most recently published
    copy is kept (ties go to the provider listed first).
    """
    ordered = sorted(
        (job for snapshot in snapshots for job in snapshot.jobs),
        key=lambda job: job.published_at,
        reverse=True,
    )
    unique: dict[tuple[str, str], LiveJob] = {}
    for job in ordered:
        unique.setdefault((_normalise(job.title), _normalise(job.company)), job)
    return list(unique.values())


def _matches(job: LiveJob, terms: list[str], location: str, remote_only: bool, sources: set[str]) -> bool:
    if sources and job.source.id not in sources:
        return False
    if remote_only and not job.remote:
        return False
    if location and location not in job.location.lower():
        return False
    if terms:
        haystack = " ".join([job.title, job.company, *job.tags]).lower()
        return all(term in haystack for term in terms)
    return True


def _last_update(snapshots: list[FeedSnapshot]) -> str | None:
    updated = [snapshot.updated_at for snapshot in snapshots if snapshot.updated_at]
    return max(updated).strftime("%Y-%m-%dT%H:%M:%SZ") if updated else None


class LiveJobBoard:
    def __init__(self, cache: FeedCache):
        self._cache = cache
        self._lock = threading.Lock()
        self._merged_versions: tuple[int, ...] | None = None
        self._merged: list[LiveJob] = []
        self._by_id: dict[str, LiveJob] = {}

    def _current(self) -> tuple[list[LiveJob], list[FeedSnapshot]]:
        snapshots = self._cache.snapshots()
        versions = tuple(snapshot.version for snapshot in snapshots)
        with self._lock:
            if versions != self._merged_versions:   # a feed changed: merge again
                self._merged = merge(snapshots)
                self._by_id = {job.id: job for job in self._merged}
                self._merged_versions = versions
            return self._merged, snapshots

    def search(
        self,
        q: str = "",
        location: str = "",
        remote_only: bool = False,
        sources: list[str] | None = None,
        page: int = 1,
        per_page: int = 20,
    ) -> dict[str, object]:
        """One page of listings as the ``/api/public/live-jobs`` response body."""
        jobs, snapshots = self._current()
        terms = q.lower().split()
        wanted = {source.lower() for source in sources or []}
        matching = [
            job for job in jobs
            if _matches(job, terms, location.strip().lower(), remote_only, wanted)
        ]
        start = (page - 1) * per_page
        return {
            "jobs": [job.to_dict() for job in matching[start:start + per_page]],
            "total": len(matching),
            "page": page,
            "per_page": per_page,
            "sources": [
                {**snapshot.provider.source.to_dict(), "ok": snapshot.ok} for snapshot in snapshots
            ],
            "updated_at": _last_update(snapshots),
        }

    def summary(self) -> dict[str, object]:
        """Listing counts per source for the admin overview.

        Counts are after cross-posting de-duplication, so they add up to
        ``total``.
        """
        jobs, snapshots = self._current()
        per_source: dict[str, int] = {}
        for job in jobs:
            per_source[job.source.id] = per_source.get(job.source.id, 0) + 1
        return {
            "total": len(jobs),
            "updated_at": _last_update(snapshots),
            "sources": [
                {
                    "id": snapshot.provider.id,
                    "name": snapshot.provider.name,
                    "ok": snapshot.ok,
                    "count": per_source.get(snapshot.provider.id, 0),
                }
                for snapshot in snapshots
            ],
        }

    def get(self, job_id: str) -> LiveJob | None:
        self._current()
        with self._lock:
            return self._by_id.get(job_id)


_board: LiveJobBoard | None = None
_board_lock = threading.Lock()


def get_board() -> LiveJobBoard:
    """The process-wide board, built from ``Config`` on first use.

    With ``LIVE_JOBS_ENABLED`` off it has no providers: every search is empty
    and no request ever leaves the server.
    """
    global _board
    with _board_lock:
        if _board is None:
            providers = enabled_providers(Config.LIVE_JOBS_SOURCES) if Config.LIVE_JOBS_ENABLED else []
            _board = LiveJobBoard(FeedCache(
                providers, Config.LIVE_JOBS_CACHE_TTL_SECONDS, Config.LIVE_JOBS_MAX_PER_SOURCE
            ))
        return _board


def set_board(board: LiveJobBoard | None) -> None:
    """Replace the process-wide board (tests; ``None`` rebuilds from ``Config``)."""
    global _board
    with _board_lock:
        _board = board
