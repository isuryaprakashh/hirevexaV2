"""Server-side cache of the provider feeds.

Visitors never trigger provider traffic directly: every listing served comes
from this cache, and a feed is re-fetched at most once per TTL (default 30
minutes; a provider can demand a longer interval).

Behaviour, per provider:

* First use: the feed is fetched while the caller waits (all providers in
  parallel, each bounded by the HTTP timeouts).
* Later, when the copy is older than the TTL: the stale copy is served
  immediately and one refresh runs in the background ("stale-while-
  revalidate"). A refresh already in flight is never duplicated.
* On failure the previous listings are kept and served ("stale-while-error"),
  the source is reported as ``ok: false``, and the next attempt waits for a
  short back-off instead of the full TTL.

State lives in this process, which is one of the reasons the server runs as a
single process (see the Dockerfile).
"""
from __future__ import annotations

import logging
import threading
import time
from collections.abc import Callable
from concurrent.futures import Executor, ThreadPoolExecutor, wait
from dataclasses import dataclass
from datetime import datetime, timezone

from jobboard.http import FeedError, fetch_json
from jobboard.models import LiveJob
from jobboard.providers.base import FetchJson, Provider

logger = logging.getLogger(__name__)

_ERROR_BACKOFF_SECONDS = 300.0


@dataclass(frozen=True)
class FeedSnapshot:
    """What the cache currently holds for one provider."""

    provider: Provider
    jobs: tuple[LiveJob, ...]
    ok: bool                         # did the most recent fetch succeed?
    updated_at: datetime | None      # when `jobs` was last fetched successfully
    version: int                     # increases every time `jobs` is replaced


class _Feed:
    """Mutable cache entry. All fields are guarded by ``FeedCache._lock``."""

    def __init__(self, provider: Provider):
        self.provider = provider
        self.jobs: tuple[LiveJob, ...] = ()
        self.ok = False
        self.updated_at: datetime | None = None
        self.version = 0
        self.attempted = False
        self.next_refresh = 0.0          # monotonic time
        self.refreshing = False

    def snapshot(self) -> FeedSnapshot:
        return FeedSnapshot(self.provider, self.jobs, self.ok, self.updated_at, self.version)


class FeedCache:
    def __init__(
        self,
        providers: list[Provider],
        ttl_seconds: float,
        max_jobs_per_source: int,
        fetch: FetchJson = fetch_json,
        executor: Executor | None = None,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._feeds = [_Feed(provider) for provider in providers]
        self._ttl = ttl_seconds
        self._max_jobs = max_jobs_per_source
        self._fetch = fetch
        self._executor = executor or ThreadPoolExecutor(
            max_workers=max(1, len(providers)), thread_name_prefix="jobfeed"
        )
        self._clock = clock
        self._lock = threading.Lock()

    def snapshots(self) -> list[FeedSnapshot]:
        """Current listings of every provider, refreshing what is due."""
        with self._lock:
            now = self._clock()
            due = [feed for feed in self._feeds if not feed.refreshing and now >= feed.next_refresh]
            for feed in due:
                feed.refreshing = True   # at most one refresh in flight per provider
            never_fetched = {id(feed) for feed in due if not feed.attempted}
        # Submitted outside the lock: `_refresh` takes it to store the result.
        futures = {id(feed): self._executor.submit(self._refresh, feed) for feed in due}
        first_loads = [future for key, future in futures.items() if key in never_fetched]
        # Only a feed that has never been fetched is worth waiting for.
        wait(first_loads)
        with self._lock:
            return [feed.snapshot() for feed in self._feeds]

    def _refresh(self, feed: _Feed) -> None:
        provider = feed.provider
        jobs: tuple[LiveJob, ...] | None = None
        try:
            jobs = tuple(provider.fetch(self._fetch)[:self._max_jobs])
        except (FeedError, ValueError, TypeError, KeyError, AttributeError) as error:
            logger.warning("Job feed %s failed: %s", provider.name, error)
        except Exception:   # an adapter bug must not leave `refreshing` set forever
            logger.exception("Job feed %s failed unexpectedly", provider.name)
        with self._lock:
            feed.attempted = True
            feed.refreshing = False
            feed.ok = jobs is not None
            if jobs is None:
                feed.next_refresh = self._clock() + _ERROR_BACKOFF_SECONDS
            else:
                feed.jobs = jobs
                feed.version += 1
                feed.updated_at = datetime.now(timezone.utc)
                feed.next_refresh = self._clock() + max(self._ttl, provider.min_refresh_seconds)
                logger.info("Job feed %s refreshed: %d listings", provider.name, len(jobs))
