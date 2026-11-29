"""External food databases: USDA FoodData Central and Open Food Facts."""

from functools import lru_cache

import httpx

from app.core.config import get_settings

from .common import ExternalFood, SourceNotConfigured, SourceUnavailable
from .off import OpenFoodFacts
from .usda import USDAFoodDataCentral


class FoodSources:
    """The configured external sources. Tests replace this through the `get_food_sources` dependency."""

    def __init__(self, usda: USDAFoodDataCentral | None, off: OpenFoodFacts | None):
        self.usda, self.off = usda, off


@lru_cache
def _default_sources() -> FoodSources:
    s = get_settings()
    if not s.external_foods_enabled:
        return FoodSources(None, None)
    client = httpx.Client(timeout=s.external_timeout_seconds, headers={"User-Agent": s.off_user_agent}, follow_redirects=True)
    return FoodSources(USDAFoodDataCentral(client, s.usda_api_key, s.usda_base_url), OpenFoodFacts(client, s.off_base_url))


def get_food_sources() -> FoodSources:
    return _default_sources()


__all__ = ["ExternalFood", "FoodSources", "OpenFoodFacts", "SourceNotConfigured", "SourceUnavailable", "USDAFoodDataCentral", "get_food_sources"]
