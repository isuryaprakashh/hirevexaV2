"""A stand-in for requests.Session that replays scripted responses."""
from __future__ import annotations

import requests


class FakeResponse:
    def __init__(self, status_code=200, payload=None, text=None):
        self.status_code = status_code
        self._payload = payload if payload is not None else {}
        self.text = text if text is not None else str(self._payload)

    def json(self):
        return self._payload

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(f"{self.status_code} error")


class FakeSession:
    """``routes`` maps a URL suffix to a response, an exception or a callable(json)."""

    def __init__(self, routes):
        self.routes = routes
        self.calls: list[tuple[str, dict]] = []
        self.timeouts: list = []

    def post(self, url, json=None, timeout=None):
        self.calls.append((url, json))
        self.timeouts.append(timeout)
        for suffix, outcome in self.routes.items():
            if url.endswith(suffix):
                if isinstance(outcome, Exception):
                    raise outcome
                return outcome(json) if callable(outcome) else outcome
        return FakeResponse(404, text="404 page not found")
