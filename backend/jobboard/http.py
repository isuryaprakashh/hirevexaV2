"""The one HTTP call the job board makes: GET a provider feed as JSON."""
from __future__ import annotations

import requests

from config import Config

_CONNECT_TIMEOUT_SECONDS = 3.05
# The largest feed today is about 3 MB; anything far beyond that is not a feed.
_MAX_FEED_BYTES = 25 * 1024 * 1024


class FeedError(RuntimeError):
    """A feed could not be fetched or was not usable JSON."""


def fetch_json(url: str, params: dict[str, object] | None = None) -> object:
    """Fetch ``url`` with a descriptive User-Agent and short timeouts.

    Raises ``FeedError`` for network problems, error statuses, oversized
    bodies and bodies that are not JSON.
    """
    try:
        response = requests.get(
            url,
            params=params,
            headers={"User-Agent": Config.LIVE_JOBS_USER_AGENT, "Accept": "application/json"},
            timeout=(_CONNECT_TIMEOUT_SECONDS, Config.LIVE_JOBS_TIMEOUT_SECONDS),
        )
        response.raise_for_status()
        if len(response.content) > _MAX_FEED_BYTES:
            raise FeedError("feed is unexpectedly large")
        return response.json()
    except (requests.RequestException, ValueError) as error:
        raise FeedError(f"{type(error).__name__}: {error}") from error
