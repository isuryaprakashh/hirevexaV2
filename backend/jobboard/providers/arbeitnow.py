"""Arbeitnow: https://www.arbeitnow.com/api/job-board-api (Europe-focused).

The feed is ordered newest first and updated hourly; the first page (a few
hundred listings) is all the board needs. Descriptions arrive as HTML that has
been entity-escaped once more, which ``html_to_text`` unwraps.
"""
from __future__ import annotations

from jobboard.models import LiveJob
from jobboard.providers.base import Provider, listing_list


class Arbeitnow(Provider):
    id = "arbeitnow"
    name = "Arbeitnow"
    url = "https://www.arbeitnow.com"
    feed_url = "https://www.arbeitnow.com/api/job-board-api"

    def items(self, payload: object) -> list[object]:
        return listing_list(payload, "data")

    def to_job(self, item: dict) -> LiveJob:
        return self.build(
            provider_id=item.get("slug"),
            title=item.get("title"),
            company=item.get("company_name"),
            url=item.get("url"),
            published_at=item.get("created_at"),
            description_html=item.get("description"),
            location=item.get("location"),
            remote=item.get("remote") is True,
            employment=item.get("job_types"),
            tag_values=item.get("tags"),
        )
