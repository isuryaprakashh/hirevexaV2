"""What every provider adapter shares.

An adapter declares where its feed lives and how one feed item maps to a
``LiveJob``. Everything that must be identical across sources lives here:
skipping malformed items instead of failing the feed, turning HTML into plain
text, accepting only http(s) links, and building URL-safe ids.
"""
from __future__ import annotations

import hashlib
import html
import logging
import re
from abc import ABC, abstractmethod
from collections.abc import Callable, Iterable
from datetime import datetime, timezone

from jobboard.html_text import excerpt, html_to_text
from jobboard.models import LiveJob, Source

logger = logging.getLogger(__name__)

# ``fetch_json(url, params)`` -> decoded JSON. Supplied by the cache so adapters
# never deal with HTTP details (headers, timeouts) and tests can replay fixtures.
FetchJson = Callable[[str, dict[str, object] | None], object]

_URL_RE = re.compile(r"^https?://[^\s<>\"']+$", re.IGNORECASE)
_SAFE_ID_RE = re.compile(r"^[A-Za-z0-9._~-]{1,80}$")
# Five or more digits: an entity number, not part of a brand like "84 Lumber".
_REGISTRATION_NUMBER_RE = re.compile(r"^\d{5,}\s+(?=\S)")
_MAX_TAGS = 10
_MAX_TAG_CHARS = 40
_MAX_LINE_CHARS = 200
_MAX_DESCRIPTION_CHARS = 20_000
_PERIODS = {
    "yearly": "year", "annual": "year", "annually": "year", "year": "year",
    "monthly": "month", "month": "month", "weekly": "week", "week": "week",
    "daily": "day", "hourly": "hour", "hour": "hour",
}
# Checked in order: "fulltime fixed term" is full-time, not a contract.
_EMPLOYMENT_TYPES = (
    ("intern", "Internship"),
    ("part", "Part-time"),
    ("full", "Full-time"),
    ("freelance", "Freelance"),
    ("contract", "Contract"),
    ("temporary", "Temporary"),
)


class SkipItem(ValueError):
    """A feed item that cannot become a listing (no title, no link, ...)."""


def line(value: object, limit: int = _MAX_LINE_CHARS) -> str:
    """A feed string as one clean line of text; anything else is ``""``."""
    if not isinstance(value, (str, int)) or isinstance(value, bool):
        return ""
    return " ".join(html.unescape(str(value)).split())[:limit].strip()


def required_line(value: object) -> str:
    text = line(value)
    if not text:
        raise SkipItem("missing required text")
    return text


def http_url(value: object) -> str | None:
    """``value`` if it is an http(s) URL, else ``None`` (no javascript: links)."""
    return value.strip() if isinstance(value, str) and _URL_RE.match(value.strip()) else None


def company_name(value: object) -> str:
    """The employer's name without a leading registration number.

    Some feeds prefix the legal entity's number ("2005105032 Thermo Fisher
    Scientific Pte. Ltd."). Only a long, purely numeric first token is
    dropped, so real names that start with a number ("1800 Contacts",
    "84 Lumber") are kept.
    """
    name = required_line(value)
    stripped = _REGISTRATION_NUMBER_RE.sub("", name, count=1)
    return stripped or name


def required_url(value: object) -> str:
    url = http_url(value)
    if url is None:
        raise SkipItem("missing original posting URL")
    return url


def tags(values: object) -> tuple[str, ...]:
    if not isinstance(values, (list, tuple)):
        return ()
    cleaned = dict.fromkeys(line(value, _MAX_TAG_CHARS) for value in values)
    return tuple(tag for tag in cleaned if tag)[:_MAX_TAGS]


def employment_type(values: object) -> str | None:
    """Map a provider's wording ("full_time", "Full Time", ["fulltime permanent"])
    to one display value, or ``None`` when nothing recognisable is given."""
    candidates = values if isinstance(values, (list, tuple)) else [values]
    for candidate in candidates:
        text = line(candidate).lower().replace("-", "").replace("_", "").replace(" ", "")
        for marker, label in _EMPLOYMENT_TYPES:
            if marker in text:
                return label
    return None


def salary_range(low: object, high: object, currency: object = "", period: object = "") -> str | None:
    """"USD 65,000 - 80,000 / year" from numeric bounds; ``None`` without any."""
    amounts = [
        int(value) for value in (low, high)
        if isinstance(value, (int, float)) and not isinstance(value, bool) and value > 0
    ]
    if not amounts:
        return None
    text = " - ".join(f"{amount:,}" for amount in dict.fromkeys(amounts))
    code = line(currency, 8).upper()
    unit = _PERIODS.get(line(period, 20).lower())
    return f"{code} {text}".strip() + (f" / {unit}" if unit else "")


def utc_datetime(value: object) -> datetime:
    """A unix timestamp or ISO 8601 string as an aware UTC datetime."""
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return datetime.fromtimestamp(value, timezone.utc)
    if isinstance(value, str) and value.strip():
        try:
            moment = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
        except ValueError:
            raise SkipItem("unreadable publication date") from None
        # Feeds that omit the offset publish in UTC.
        return moment.replace(tzinfo=timezone.utc) if moment.tzinfo is None else moment.astimezone(timezone.utc)
    raise SkipItem("missing publication date")


class Provider(ABC):
    """One job source. Subclasses set the class attributes and implement
    ``items`` and ``to_job``; ``fetch`` may be overridden for paginated feeds."""

    id: str
    name: str
    url: str                 # the source's home page, linked as attribution
    feed_url: str
    feed_params: dict[str, object] | None = None
    # Sources that publish a "do not poll more often than" rule set it here;
    # the cache never refreshes them faster, whatever the configured TTL.
    min_refresh_seconds: int = 0

    @property
    def source(self) -> Source:
        return Source(self.id, self.name, self.url)

    def fetch(self, fetch_json: FetchJson) -> list[LiveJob]:
        return self.parse(fetch_json(self.feed_url, self.feed_params))

    @abstractmethod
    def items(self, payload: object) -> Iterable[object]:
        """The raw listing objects inside a decoded feed response."""

    @abstractmethod
    def to_job(self, item: dict) -> LiveJob:
        """Normalise one raw listing. Raise ``SkipItem`` to leave it out."""

    def parse(self, payload: object) -> list[LiveJob]:
        """All usable listings of a feed response.

        A feed nobody controls will contain odd rows; one bad row is skipped,
        it does not cost the other listings.
        """
        jobs: list[LiveJob] = []
        skipped = 0
        for item in self.items(payload):
            try:
                if not isinstance(item, dict):
                    raise SkipItem("not an object")
                jobs.append(self.to_job(item))
            except (SkipItem, KeyError, TypeError, ValueError, OverflowError, OSError):
                skipped += 1
        if skipped:
            logger.info("%s: skipped %d unusable listing(s)", self.name, skipped)
        return jobs

    def job_id(self, provider_id: object) -> str:
        """``"<source>:<id>"``. Ids that are not URL-safe (some are whole URLs)
        are replaced by a stable hash."""
        raw = line(provider_id, 500)
        if not raw:
            raise SkipItem("missing id")
        if not _SAFE_ID_RE.match(raw):
            raw = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:20]
        return f"{self.id}:{raw}"

    def build(
        self,
        *,
        provider_id: object,
        title: object,
        company: object,
        url: object,
        published_at: object,
        description_html: object,
        location: object = "",
        remote: bool = True,
        company_logo: object = None,
        employment: object = None,
        tag_values: object = (),
        salary: str | None = None,
    ) -> LiveJob:
        """Assemble a ``LiveJob`` from raw feed values, cleaning each one."""
        description = html_to_text(description_html)[:_MAX_DESCRIPTION_CHARS]
        return LiveJob(
            id=self.job_id(provider_id),
            source=self.source,
            title=required_line(title),
            company=company_name(company),
            url=required_url(url),
            published_at=utc_datetime(published_at),
            description=description,
            excerpt=excerpt(description),
            location=line(location),
            remote=remote,
            company_logo=http_url(company_logo),
            employment_type=employment_type(employment),
            tags=tags(tag_values),
            salary=salary,
        )


def listing_list(payload: object, key: str) -> list[object]:
    """``payload[key]`` when the response has the expected envelope."""
    if not isinstance(payload, dict) or not isinstance(payload.get(key), list):
        raise ValueError(f"unexpected feed shape: no '{key}' list")
    return payload[key]
