"""Himalayas: https://himalayas.app/jobs/api (remote jobs only).

The API returns at most 20 listings per request and pages with a cursor
(``nextCursor`` -> ``?cursor=``). A refresh reads the first few pages, newest
first, which is plenty for the board and keeps the request count small.
"""
from __future__ import annotations

from jobboard.models import LiveJob
from jobboard.providers.base import FetchJson, Provider, listing_list, salary_range

_PAGE_SIZE = 20
_PAGES_PER_REFRESH = 3
_LOCATIONS_SHOWN = 3
# A list this long is effectively "anywhere"; naming three of them would mislead.
_WORLDWIDE_AT = 25


def restriction_summary(countries: list[str]) -> str:
    """A short location line from Himalayas' country restrictions.

    Listings can name dozens of countries, which made the location field a
    paragraph. Up to three are shown, then "+N more"; a very long list (or
    none) reads as "Worldwide".
    """
    countries = [name for name in dict.fromkeys(" ".join(c.split()) for c in countries) if name]
    if not countries or len(countries) >= _WORLDWIDE_AT:
        return "Worldwide"
    shown = ", ".join(countries[:_LOCATIONS_SHOWN])
    hidden = len(countries) - _LOCATIONS_SHOWN
    return f"{shown} +{hidden} more" if hidden > 0 else shown


class Himalayas(Provider):
    id = "himalayas"
    name = "Himalayas"
    url = "https://himalayas.app"
    feed_url = "https://himalayas.app/jobs/api"

    def fetch(self, fetch_json: FetchJson) -> list[LiveJob]:
        jobs: list[LiveJob] = []
        cursor: object = None
        for _ in range(_PAGES_PER_REFRESH):
            params: dict[str, object] = {"limit": _PAGE_SIZE}
            if cursor:
                params["cursor"] = cursor
            payload = fetch_json(self.feed_url, params)
            jobs.extend(self.parse(payload))
            cursor = payload.get("nextCursor") if isinstance(payload, dict) else None
            if not isinstance(cursor, str) or not cursor:
                break
        return jobs

    def items(self, payload: object) -> list[object]:
        return listing_list(payload, "jobs")

    def to_job(self, item: dict) -> LiveJob:
        restrictions = item.get("locationRestrictions")
        countries = [c for c in restrictions if isinstance(c, str)] if isinstance(restrictions, list) else []
        categories = item.get("categories") if isinstance(item.get("categories"), list) else []
        return self.build(
            # `guid` is the posting's URL; `build` turns it into a stable hash.
            provider_id=item.get("guid"),
            title=item.get("title"),
            company=item.get("companyName"),
            url=item.get("applicationLink") or item.get("guid"),
            published_at=item.get("pubDate"),
            description_html=item.get("description") or item.get("excerpt"),
            location=restriction_summary(countries),
            company_logo=item.get("companyLogo"),
            employment=item.get("employmentType"),
            # Categories are slugs such as "Product-Launch-Manager".
            tag_values=[c.replace("-", " ") for c in categories if isinstance(c, str)],
            salary=salary_range(
                item.get("minSalary"), item.get("maxSalary"),
                item.get("currency"), item.get("salaryPeriod"),
            ),
        )
