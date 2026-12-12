"""Remotive: https://remotive.com/api/remote-jobs (remote jobs only)."""
from __future__ import annotations

from jobboard.models import LiveJob
from jobboard.providers.base import Provider, line, listing_list


class Remotive(Provider):
    id = "remotive"
    name = "Remotive"
    url = "https://remotive.com"
    feed_url = "https://remotive.com/api/remote-jobs"
    # Remotive's API notice: "we advise max. 4 times a day [...] excessive
    # requests will be blocked". Listings are delayed 24 hours anyway.
    min_refresh_seconds = 6 * 60 * 60

    def items(self, payload: object) -> list[object]:
        return listing_list(payload, "jobs")

    def to_job(self, item: dict) -> LiveJob:
        return self.build(
            provider_id=item.get("id"),
            title=item.get("title"),
            company=item.get("company_name"),
            url=item.get("url"),
            published_at=item.get("publication_date"),
            description_html=item.get("description"),
            location=item.get("candidate_required_location"),
            company_logo=item.get("company_logo"),
            employment=item.get("job_type"),
            tag_values=item.get("tags") or [item.get("category")],
            salary=line(item.get("salary")) or None,
        )
