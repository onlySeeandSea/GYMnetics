"""Food database adapters.

Each adapter maps an external source into GYMnetics FoodItem fields with source attribution.
Only the local prototype catalogue is active. The others are interfaces ready for implementation;
they do not make network calls yet (no API keys are configured, and USDA FDC requires a free key).
"""

from typing import Protocol


class FoodSource(Protocol):
    name: str

    def search(self, query: str, limit: int = 20) -> list[dict]: ...
    def by_barcode(self, barcode: str) -> dict | None: ...


class NotConfiguredError(RuntimeError):
    pass


class USDAFoodDataCentralAdapter:
    """USDA FoodData Central (https://fdc.nal.usda.gov). Requires GYMNETICS_USDA_API_KEY. Planned: Milestone 4."""

    name = "usda_fdc"

    def search(self, query: str, limit: int = 20) -> list[dict]:
        raise NotConfiguredError("USDA FoodData Central adapter is not implemented yet.")

    def by_barcode(self, barcode: str) -> dict | None:
        raise NotConfiguredError("USDA FoodData Central adapter is not implemented yet.")


class OpenFoodFactsAdapter:
    """Open Food Facts (https://world.openfoodfacts.org), mainly for packaged foods and barcodes. Planned: Milestone 4."""

    name = "open_food_facts"

    def search(self, query: str, limit: int = 20) -> list[dict]:
        raise NotConfiguredError("Open Food Facts adapter is not implemented yet.")

    def by_barcode(self, barcode: str) -> dict | None:
        raise NotConfiguredError("Open Food Facts adapter is not implemented yet.")


class FilipinoFoodAdapter:
    """Custom Filipino food database, to be built from the FNRI Philippine Food Composition Tables. Planned: Milestone 4."""

    name = "fnri"

    def search(self, query: str, limit: int = 20) -> list[dict]:
        raise NotConfiguredError("Filipino food database adapter is not implemented yet.")

    def by_barcode(self, barcode: str) -> dict | None:
        return None
