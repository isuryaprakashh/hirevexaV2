"""Remote OK: https://remoteok.com/api (remote jobs only).

The response is a JSON list whose first element is a legal notice, followed by
the listings. Their terms ask for a link back to the Remote OK URL and for the
source to be named; the Remote OK logo must not be used, so only the hiring
company's own logo is passed through.
"""
from __future__ import annotations

import re

from jobboard.models import LiveJob
from jobboard.providers.base import Provider, salary_range

# The feed contains UTF-8 text that was decoded as Latin-1 somewhere upstream
# ("we’re" arrives as "weâ\x80\x99re"). A run of such characters is a UTF-8
# lead byte followed by continuation bytes, which is unambiguous to repair.
_MOJIBAKE_RE = re.compile(r"[\xc2-\xf4][\x80-\xbf]{1,3}")


def _repair(match: re.Match[str]) -> str:
    try:
        return match.group(0).encode("latin-1").decode("utf-8")
    except UnicodeDecodeError:
        return match.group(0)


def repair_mojibake(value: object) -> object:
    return _MOJIBAKE_RE.sub(_repair, value) if isinstance(value, str) else value


class RemoteOK(Provider):
    id = "remoteok"
    name = "Remote OK"
    url = "https://remoteok.com"
    feed_url = "https://remoteok.com/api"

    def items(self, payload: object) -> list[object]:
        if not isinstance(payload, list):
            raise ValueError("unexpected feed shape: not a list")
        # Listings have a position; the leading legal notice does not.
        return [item for item in payload if isinstance(item, dict) and "position" in item]

    def to_job(self, item: dict) -> LiveJob:
        return self.build(
            provider_id=item.get("id"),
            title=repair_mojibake(item.get("position")),
            company=repair_mojibake(item.get("company")),
            # `url` is the listing on Remote OK itself, which their terms ask us to link.
            url=item.get("url") or item.get("apply_url"),
            published_at=item.get("date") or item.get("epoch"),
            description_html=repair_mojibake(item.get("description")),
            location=repair_mojibake(item.get("location")),
            company_logo=item.get("company_logo"),
            tag_values=item.get("tags"),
            # Remote OK publishes annual figures in US dollars.
            salary=salary_range(item.get("salary_min"), item.get("salary_max"), "USD", "yearly"),
        )
