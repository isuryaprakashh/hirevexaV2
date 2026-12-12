"""The common shape every provider's listings are normalised to."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone


@dataclass(frozen=True)
class Source:
    """Where a listing came from; shown and linked next to every job."""

    id: str
    name: str
    url: str

    def to_dict(self) -> dict[str, str]:
        return {"id": self.id, "name": self.name, "url": self.url}


@dataclass(frozen=True)
class LiveJob:
    """One external job listing. ``description`` and ``excerpt`` are plain text."""

    id: str                       # "<source id>:<provider id>", URL-safe
    source: Source
    title: str
    company: str
    url: str                      # the original posting; "apply" goes here
    published_at: datetime        # timezone-aware UTC
    description: str
    excerpt: str
    location: str = ""
    remote: bool = True
    company_logo: str | None = None
    employment_type: str | None = None
    tags: tuple[str, ...] = ()
    salary: str | None = None

    def to_dict(self, include_description: bool = False) -> dict[str, object]:
        data: dict[str, object] = {
            "id": self.id,
            "source": self.source.to_dict(),
            "title": self.title,
            "company": self.company,
            "company_logo": self.company_logo,
            "location": self.location,
            "remote": self.remote,
            "employment_type": self.employment_type,
            "tags": list(self.tags),
            "salary": self.salary,
            "published_at": self.published_at.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "url": self.url,
            "excerpt": self.excerpt,
        }
        if include_description:
            data["description"] = self.description
        return data
