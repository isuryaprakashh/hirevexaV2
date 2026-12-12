"""The provider registry: every source the board knows, in display order."""
from __future__ import annotations

from jobboard.providers.arbeitnow import Arbeitnow
from jobboard.providers.base import Provider
from jobboard.providers.himalayas import Himalayas
from jobboard.providers.jobicy import Jobicy
from jobboard.providers.remoteok import RemoteOK
from jobboard.providers.remotive import Remotive

ALL_PROVIDERS: tuple[type[Provider], ...] = (Remotive, Arbeitnow, Jobicy, Himalayas, RemoteOK)


def enabled_providers(source_ids: list[str]) -> list[Provider]:
    """Instances of the providers named in ``source_ids`` (unknown ids are ignored)."""
    wanted = set(source_ids)
    return [provider() for provider in ALL_PROVIDERS if provider.id in wanted]
