import re
from typing import Optional
import httpx
from pydantic import BaseModel

BARCODE_PATTERN = re.compile(r"^\d{8,14}$")


class OpenFoodFactsError(Exception):
    """Raised when Open Food Facts cannot be reached or returns an unexpected error."""


class OpenFoodFactsProduct(BaseModel):
    barcode: str
    product_name: Optional[str] = None
    brands: Optional[str] = None
    ingredients_text: Optional[str] = None


class OpenFoodFactsClient:
    """Async client for the Open Food Facts v2 product API."""

    def __init__(
        self,
        base_url: str = "https://world.openfoodfacts.org/api/v2/product",
        timeout: float = 10.0,
        user_agent: str = "NutriScan/1.0 (https://github.com/nutriscan)",
        transport: Optional[httpx.AsyncBaseTransport] = None,
    ):
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self.user_agent = user_agent
        self._transport = transport

    async def fetch_product(self, barcode: str) -> Optional[OpenFoodFactsProduct]:
        """Fetch product metadata and ingredients text by barcode.

        Returns None when the product does not exist (HTTP 404 or status != 1).
        """
        cleaned_barcode = barcode.strip()
        if not BARCODE_PATTERN.fullmatch(cleaned_barcode):
            raise ValueError("Invalid barcode format. Must be 8 to 14 digits.")
        url = f"{self.base_url}/{cleaned_barcode}.json"
        client_kwargs = {
            "timeout": self.timeout,
            "headers": {"User-Agent": self.user_agent},
        }
        if self._transport is not None:
            client_kwargs["transport"] = self._transport

        try:
            async with httpx.AsyncClient(**client_kwargs) as client:
                response = await client.get(url)
        except httpx.HTTPError as exc:
            raise OpenFoodFactsError(f"Failed to query Open Food Facts: {exc}") from exc

        if response.status_code == 404:
            return None
        if response.status_code >= 400:
            raise OpenFoodFactsError(
                f"Open Food Facts returned HTTP {response.status_code}"
            )

        payload = response.json()
        if payload.get("status") != 1 or not isinstance(payload.get("product"), dict):
            return None

        product = payload["product"]
        product_name = (
            product.get("product_name") or product.get("product_name_en") or ""
        ).strip() or None
        brands = (product.get("brands") or "").strip() or None
        ingredients_text = (
            product.get("ingredients_text_en") or product.get("ingredients_text") or ""
        ).strip() or None

        return OpenFoodFactsProduct(
            barcode=cleaned_barcode,
            product_name=product_name,
            brands=brands,
            ingredients_text=ingredients_text,
        )
