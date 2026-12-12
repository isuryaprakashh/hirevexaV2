"""Jobicy: https://jobicy.com/api/jobs (remote jobs only).

This is the unified endpoint Jobicy's responses recommend; the older
``/api/v2/remote-jobs`` returns the same listings with a migration notice.
"""
from __future__ import annotations

from jobboard.models import LiveJob
from jobboard.providers.base import Provider, listing_list, salary_range


class Jobicy(Provider):
    id = "jobicy"
    name = "Jobicy"
    url = "https://jobicy.com"
    feed_url = "https://jobicy.com/api/jobs"
    feed_params = {"count": 50}

    def items(self, payload: object) -> list[object]:
        return listing_list(payload, "jobs")

    def to_job(self, item: dict) -> LiveJob:
        industries = item.get("jobIndustry") if isinstance(item.get("jobIndustry"), list) else []
        return self.build(
            provider_id=item.get("id"),
            title=item.get("jobTitle"),
            company=item.get("companyName"),
            url=item.get("url"),
            published_at=item.get("pubDate"),
            description_html=item.get("jobDescription") or item.get("jobExcerpt"),
            location=item.get("jobGeo"),
            company_logo=item.get("companyLogo"),
            employment=item.get("jobType"),
            tag_values=[*industries, item.get("jobLevel")],
            salary=salary_range(
                item.get("salaryMin"), item.get("salaryMax"),
                item.get("salaryCurrency"), item.get("salaryPeriod"),
            ),
        )
