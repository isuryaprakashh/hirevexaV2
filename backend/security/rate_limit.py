"""Per-IP rate limiting, in memory.

A sliding window per (bucket, client IP): the timestamps of the most recent
requests are kept, and a request is refused with 429 and ``Retry-After`` when
the window is full.

Scope and limits of this design, on purpose:

* Counters live in this process. With several worker processes each would
  count separately, so the effective limit would be multiplied; the app runs
  as one process (see the Dockerfile). Move this to Redis before scaling out.
* The client is ``request.remote_addr``. Behind a reverse proxy set
  ``TRUSTED_PROXY_COUNT`` so that is the real client, not the proxy.
* It slows down password guessing and bulk abuse of the public write routes;
  it is not a defence against a distributed attack.
"""
from __future__ import annotations

import functools
import math
import threading
import time
from collections import deque
from collections.abc import Callable

from flask import request

from config import Config
from errors import AppError

_WINDOW_SECONDS = 60.0
# Stale client entries are swept when the table grows past this size.
_SWEEP_THRESHOLD = 10_000


class RateLimited(AppError):
    status = 429
    code = "rate_limited"

    def __init__(self, retry_after: int):
        super().__init__("Too many requests. Please wait a moment and try again.")
        self.retry_after = retry_after


class RateLimiter:
    """Sliding-window counter. Thread-safe; ``clock`` is injectable for tests."""

    def __init__(self, window_seconds: float = _WINDOW_SECONDS, clock: Callable[[], float] = time.monotonic):
        self._window = window_seconds
        self._clock = clock
        self._hits: dict[tuple[str, str], deque[float]] = {}
        self._lock = threading.Lock()

    def check(self, bucket: str, client: str, limit: int) -> int:
        """Record one request. Returns 0 when allowed, else seconds to wait."""
        now = self._clock()
        with self._lock:
            if len(self._hits) > _SWEEP_THRESHOLD:
                self._sweep(now)
            hits = self._hits.setdefault((bucket, client), deque())
            while hits and now - hits[0] >= self._window:
                hits.popleft()
            if len(hits) >= limit:
                return max(1, math.ceil(self._window - (now - hits[0])))
            hits.append(now)
            return 0

    def _sweep(self, now: float) -> None:
        stale = [key for key, hits in self._hits.items() if not hits or now - hits[-1] >= self._window]
        for key in stale:
            del self._hits[key]

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


limiter = RateLimiter()


def rate_limit(bucket: str, limit_setting: str):
    """Decorator: at most ``Config.<limit_setting>`` requests per minute per IP.

    The limit is read on every request, so it follows configuration changes
    (and test overrides) without re-registering routes.
    """

    def decorator(view):
        @functools.wraps(view)
        def wrapped(*args, **kwargs):
            if Config.RATE_LIMIT_ENABLED:
                wait = limiter.check(bucket, request.remote_addr or "unknown", getattr(Config, limit_setting))
                if wait:
                    raise RateLimited(wait)
            return view(*args, **kwargs)

        return wrapped

    return decorator
