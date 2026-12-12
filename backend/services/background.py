"""Work that continues after the HTTP response has been sent.

Resume analysis takes seconds to a minute (embeddings plus an LLM review) and
SMTP is slow, so neither runs inside a request. Tasks go to a small thread
pool inside this process.

That is a deliberate single-process design: there is no external queue, so a
task that was queued or running when the process stops is lost. The one task
that matters, resume analysis, is recoverable because its state is in the
database: ``application_service.resume_pending_analyses()`` re-queues every
application still marked ``pending`` on startup.
"""
from __future__ import annotations

import logging
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor

from config import Config

logger = logging.getLogger(__name__)


class BackgroundRunner:
    """Runs callables on worker threads; failures are logged, never raised."""

    def __init__(self, workers: int):
        self._workers = workers
        self._executor: ThreadPoolExecutor | None = None
        # Tests set this to run tasks immediately on the calling thread.
        self.inline = False

    def submit(self, task: Callable[..., object], *args: object) -> None:
        if self.inline:
            self._run(task, *args)
            return
        if self._executor is None:
            self._executor = ThreadPoolExecutor(self._workers, thread_name_prefix="background")
        self._executor.submit(self._run, task, *args)

    @staticmethod
    def _run(task: Callable[..., object], *args: object) -> None:
        try:
            task(*args)
        except Exception:   # a worker thread has nobody to report to
            logger.exception("Background task %s failed", getattr(task, "__name__", task))


background = BackgroundRunner(Config.BACKGROUND_WORKERS)
