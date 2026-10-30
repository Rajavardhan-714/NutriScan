import json
import os
from typing import Any, Dict, Optional
import httpx


class GeminiVisionClient:
    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or os.environ.get("GEMINI_API_KEY", "")
        self.base_url = "https://generativelanguage.googleapis.com/v1beta"

    async def extract_ingredients(self, image_bytes: bytes, mime_type: str = "image/jpeg") -> Dict[str, Any]:
        """Prompts Gemini Vision for structured JSON OCR extraction without persisting image bytes."""
        if not self.api_key:
            # Fallback mock when no API key is provided
            return {
                "raw_text": "Ingredients: sugar, palm oil, E621, natural flavour",
                "extracted_ingredients": [
                    {"raw_name": "sugar", "sub_ingredients": []},
                    {"raw_name": "palm oil", "sub_ingredients": []},
                    {"raw_name": "E621", "sub_ingredients": []},
                    {"raw_name": "natural flavour", "sub_ingredients": []},
                ],
            }

        # Real Gemini REST API call with structured schema prompt
        prompt = (
            "You are an expert OCR vision model. Extract the ingredient list from this packaging image. "
            "Return valid JSON matching this schema exactly:\n"
            "{\n"
            '  "raw_text": "verbatim text printed on package",\n'
            '  "extracted_ingredients": [\n'
            '     {"raw_name": "Ingredient Name", "sub_ingredients": ["sub1", "sub2"]}\n'
            "  ]\n"
            "}\n"
            "Unpack nested parenthetical ingredients into sub_ingredients. Do not include markdown code fences."
        )

        import base64
        b64_image = base64.b64encode(image_bytes).decode("utf-8")

        payload = {
            "contents": [
                {
                    "parts": [
                        {"text": prompt},
                        {"inline_data": {"mime_type": mime_type, "data": b64_image}},
                    ]
                }
            ],
            "generationConfig": {"response_mime_type": "application/json"},
        }

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                f"{self.base_url}/models/gemini-1.5-flash:generateContent?key={self.api_key}",
                json=payload,
            )
            resp.raise_for_status()
            data = resp.json()
            text_response = data["candidates"][0]["content"]["parts"][0]["text"]
            return json.loads(text_response)

    async def explain_ingredient(self, ingredient_name: str, tier: str) -> str:
        """Generates a plain-language explanation of 40 words or fewer for flagged ingredients."""
        if not self.api_key:
            return f"Common food additive classified as {tier} severity. Used for flavoring, stability, or texture."

        prompt = (
            f"Explain the food additive '{ingredient_name}' (severity tier: {tier}) in plain English for a grocery shopper. "
            "State what it is and why it carries concerns in 40 words or fewer. Never give medical advice or clinical diagnosis."
        )

        payload = {
            "contents": [{"parts": [{"text": prompt}]}]
        }

        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                f"{self.base_url}/models/gemini-1.5-flash:generateContent?key={self.api_key}",
                json=payload,
            )
            resp.raise_for_status()
            data = resp.json()
            return data["candidates"][0]["content"]["parts"][0]["text"].strip()
