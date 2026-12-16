import asyncio
import json
import os
import time
from typing import Any, Dict, List, Optional
import httpx


class GeminiVisionClient:
    def __init__(self, api_key: Optional[str] = None):
        self._explicit_api_key = api_key
        if not api_key and not os.environ.get("GEMINI_API_KEY"):
            env_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), ".env")
            if os.path.exists(env_path):
                with open(env_path, "r", encoding="utf-8") as f:
                    for line in f:
                        line = line.strip()
                        if line and not line.startswith("#") and "=" in line:
                            k, v = line.split("=", 1)
                            os.environ.setdefault(k.strip(), v.strip().strip("'\""))
        self.base_url = "https://generativelanguage.googleapis.com/v1beta"
        self._explanation_cache: Dict[tuple, str] = {}
        self._model_cooldowns: Dict[str, float] = {}
        self._http_client: Optional[httpx.AsyncClient] = None
        self._http_loop: Optional[asyncio.AbstractEventLoop] = None

    def _get_http_client(self, timeout: float) -> httpx.AsyncClient:
        """Reuse a persistent AsyncClient per running event loop for connection/TLS pooling."""
        loop = asyncio.get_running_loop()
        if self._http_client is None or self._http_client.is_closed or self._http_loop is not loop:
            self._http_client = httpx.AsyncClient(timeout=timeout)
            self._http_loop = loop
        return self._http_client

    async def aclose(self) -> None:
        """Close the pooled AsyncClient on application shutdown."""
        if self._http_client is not None and not self._http_client.is_closed:
            await self._http_client.aclose()
        self._http_client = None
        self._http_loop = None

    @property
    def api_key(self) -> str:
        return self._explicit_api_key if self._explicit_api_key is not None else os.environ.get("GEMINI_API_KEY", "")

    @api_key.setter
    def api_key(self, value: str) -> None:
        self._explicit_api_key = value

    async def _post_generate(self, payload: Dict[str, Any], timeout: float = 20.0) -> Dict[str, Any]:
        """Call Gemini generateContent, falling back across flash models if one hits quota/429."""
        models = ["gemini-3.1-flash-lite-preview", "gemini-3-flash-preview", "gemini-2.5-flash"]
        now = time.monotonic()
        active_models = [m for m in models if self._model_cooldowns.get(m, 0.0) <= now]
        if not active_models:
            active_models = models
        last_exc: Optional[Exception] = None
        client = self._get_http_client(timeout)
        headers = {"x-goog-api-key": self.api_key}
        for model in active_models:
            try:
                resp = await client.post(
                    f"{self.base_url}/models/{model}:generateContent",
                    json=payload,
                    headers=headers,
                    timeout=timeout,
                )
                if resp.status_code in (429, 503, 404):
                    self._model_cooldowns[model] = time.monotonic() + 60.0
                    last_exc = httpx.HTTPStatusError(
                        f"HTTP {resp.status_code} for {model}",
                        request=resp.request,
                        response=resp,
                    )
                    continue
                resp.raise_for_status()
                return resp.json()
            except httpx.TimeoutException as exc:
                self._model_cooldowns[model] = time.monotonic() + 60.0
                last_exc = exc
                continue
        if last_exc:
            raise last_exc
        raise RuntimeError("No Gemini models available")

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
            "Unpack compound parenthetical lists (e.g., Thickeners (1422, 1442)) into sub_ingredients, "
            "but keep single source/origin qualifiers (e.g., Cream (From Milk), 1422 (From Maize)) together as raw_name with empty sub_ingredients. "
            "Do not include markdown code fences."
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
            "generationConfig": {
                "response_mime_type": "application/json",
                "thinkingConfig": {"thinkingBudget": 0},
            },
        }

        data = await self._post_generate(payload, timeout=25.0)
        text_response = data["candidates"][0]["content"]["parts"][0]["text"]
        return json.loads(text_response)

    async def extract_from_text(self, raw_text: str) -> Dict[str, Any]:
        """Extracts structured JSON ingredients from verbatim label text using Gemini or deterministic fallback."""
        if not self.api_key:
            from backend.app.domain.parser import parse_ingredient_hierarchy
            tree = parse_ingredient_hierarchy(raw_text)
            extracted = []
            for item in tree:
                extracted.append({
                    "raw_name": item["raw_name"],
                    "sub_ingredients": [sub["raw_name"] for sub in item.get("sub_ingredients", [])],
                })
            return {"raw_text": raw_text, "extracted_ingredients": extracted}

        prompt = (
            "You are an expert OCR vision model. Parse the ingredient list from the text below into structured JSON. "
            "Return valid JSON matching this schema exactly:\n"
            "{\n"
            '  "raw_text": "verbatim text provided",\n'
            '  "extracted_ingredients": [\n'
            '     {"raw_name": "Ingredient Name", "sub_ingredients": ["sub1", "sub2"]}\n'
            "  ]\n"
            "}\n"
            "Unpack nested parenthetical ingredients into sub_ingredients. Do not include markdown code fences.\n\n"
            f"Ingredient text: {raw_text}"
        )

        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "response_mime_type": "application/json",
                "thinkingConfig": {"thinkingBudget": 0},
            },
        }

        data = await self._post_generate(payload, timeout=25.0)
        text_response = data["candidates"][0]["content"]["parts"][0]["text"]
        return json.loads(text_response)

    async def explain_ingredient(
        self,
        ingredient_name: str,
        tier: str,
        flags: Optional[List[str]] = None,
    ) -> str:
        """Generates a thorough plain-language safety explanation for any ingredient."""
        flag_note = f" Flags: {', '.join(flags)}." if flags else ""

        def _fallback() -> str:
            tier_lower = tier.lower()
            if tier_lower == "low":
                return (
                    f"{ingredient_name} is a low-risk ingredient commonly used in food products. "
                    "It is generally considered safe for regular consumption as part of a normal diet."
                    + (f" Note: {', '.join(flags)}." if flags else "")
                )
            if tier_lower == "moderate":
                return (
                    f"{ingredient_name} is classified as Moderate severity. "
                    "It is generally recognized as safe in standard food amounts, though frequent or high intake is best kept in moderation."
                    + (f" Note: {', '.join(flags)}." if flags else "")
                )
            if tier_lower == "high":
                return (
                    f"{ingredient_name} is classified as High severity. "
                    "While permitted in foods within regulatory limits, shoppers looking to minimize heavily processed additives often limit or avoid it."
                    + (f" Note: {', '.join(flags)}." if flags else "")
                )
            return (
                f"{ingredient_name} is currently {tier} in NutriScan's database, so its specific risk tier has not been formally assigned yet. "
                "Check the product context and any allergen advisories on the label."
            )

        if not self.api_key or self.api_key == "test-key":
            return _fallback()

        cache_key = (ingredient_name.strip().lower(), tier)
        if cache_key in self._explanation_cache:
            return self._explanation_cache[cache_key]

        prompt = (
            f"Explain the food ingredient '{ingredient_name}' (NutriScan tier: {tier}.{flag_note}) "
            "in clear, plain English for a grocery shopper.\n"
            "Write 2 to 4 well-structured sentences (around 60-110 words) covering:\n"
            "1. What this ingredient is and why manufacturers put it in food.\n"
            "2. Whether it is generally safe to use/consume (for example: safe for everyday use, safe in moderation, "
            "or best limited/avoided), and any specific health, processing, or dietary considerations.\n"
            "Never give medical advice or a clinical diagnosis."
        )

        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"thinkingConfig": {"thinkingBudget": 0}},
        }

        try:
            data = await self._post_generate(payload, timeout=12.0)
            text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
            self._explanation_cache[cache_key] = text
            return text
        except Exception:
            return _fallback()

    async def explain_ingredients_batch(
        self,
        items: List[tuple],
    ) -> Dict[str, str]:
        """Explain multiple (ingredient_name, tier) pairs in a single Gemini JSON call."""
        results: Dict[str, str] = {}
        uncached: List[tuple] = []

        for name, tier in items:
            if tier.lower() == "harmless":
                results[name] = f"{name} is a whole or neutral ingredient with no safety penalty."
                continue
            cache_key = (name.strip().lower(), tier)
            if cache_key in self._explanation_cache:
                results[name] = self._explanation_cache[cache_key]
            else:
                uncached.append((name, tier))

        if not uncached:
            return results

        if not self.api_key or self.api_key == "test-key":
            for name, tier in uncached:
                results[name] = await self.explain_ingredient(name, tier)
            return results

        prompt_items = [{"name": n, "tier": t} for n, t in uncached]
        prompt = (
            "For each food ingredient below, write a concise 1-2 sentence (under 40 words) plain-English "
            "explanation for a grocery shopper covering what it is and its safety/usage context. Never give medical advice.\n"
            "Return a JSON array of objects with exact keys:\n"
            '- "name": exact string from input\n'
            '- "explanation": string\n\n'
            f"Ingredients: {json.dumps(prompt_items)}"
        )
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "response_mime_type": "application/json",
                "thinkingConfig": {"thinkingBudget": 0},
            },
        }
        try:
            data = await asyncio.wait_for(self._post_generate(payload, timeout=10.0), timeout=14.0)
            parsed = json.loads(data["candidates"][0]["content"]["parts"][0]["text"])
            if isinstance(parsed, dict) and "items" in parsed:
                parsed = parsed["items"]
            if isinstance(parsed, list):
                for entry in parsed:
                    if isinstance(entry, dict):
                        ename = str(entry.get("name", "")).strip()
                        eexpl = str(entry.get("explanation", "")).strip()
                        if ename and eexpl:
                            results[ename] = eexpl
                            for orig_name, orig_tier in uncached:
                                if orig_name.strip().lower() == ename.lower():
                                    self._explanation_cache[(orig_name.strip().lower(), orig_tier)] = eexpl
                                    results[orig_name] = eexpl
        except Exception:
            pass

        for name, tier in uncached:
            if name not in results:
                results[name] = await self.explain_ingredient(name, tier)
        return results

    async def classify_ingredient(self, ingredient_name: str) -> Optional[Dict[str, Any]]:
        """Classify a single unreviewed/unknown ingredient into Low, Moderate, or High via Gemini."""
        if not self.api_key or self.api_key == "test-key":
            return None

        prompt = (
            f"Classify the food ingredient '{ingredient_name}' for a nutrition safety app.\n"
            "Return JSON with exact keys:\n"
            '- "tier": one of "Harmless", "Low", "Moderate", or "High" '
            '(Harmless = 0-penalty neutral essentials and whole, minimally processed foods like water, oats, '
            'whole grains, nuts, seeds, fruits, vegetables, whole herbs/spices, live cultures, lactase; '
            'Low = minimally processed culinary staples and safe natural additives like plant oils, salt, '
            'natural extracts, tocopherols, lecithin; '
            'Moderate = refined sugars, refined oils, common processed additives; '
            'High = artificial sweeteners, synthetic dyes, nitrites, trans fats, controversial preservatives)\n'
            '- "sugar_related": boolean\n'
            '- "animal_derived": boolean\n'
            '- "allergen_tag": string (one of "milk", "egg", "peanut", "tree nut", "soy", "wheat", "fish", "shellfish", "sesame") or null'
        )
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "response_mime_type": "application/json",
                "thinkingConfig": {"thinkingBudget": 0},
            },
        }
        try:
            data = await self._post_generate(payload, timeout=15.0)
            parsed = json.loads(data["candidates"][0]["content"]["parts"][0]["text"])
            if parsed.get("tier") in ("Harmless", "Low", "Moderate", "High"):
                return parsed
            return None
        except Exception:
            return None

    async def classify_ingredients_batch(self, ingredient_names: List[str]) -> Dict[str, Optional[Dict[str, Any]]]:
        """Classify multiple unreviewed/unknown ingredients in a single Gemini JSON call."""
        if not ingredient_names or not self.api_key or self.api_key == "test-key":
            return {}

        prompt = (
            "Classify each food ingredient below for a nutrition safety app.\n"
            "Return a JSON array of objects, one per input ingredient, with exact keys:\n"
            '- "name": exact string from input list\n'
            '- "tier": one of "Harmless", "Low", "Moderate", or "High" '
            '(Harmless = 0-penalty neutral essentials and whole, minimally processed foods like water, oats, '
            'whole grains, nuts, seeds, fruits, vegetables, whole herbs/spices, live cultures, lactase; '
            'Low = minimally processed culinary staples and safe natural additives like plant oils, salt, '
            'natural extracts, tocopherols, lecithin; '
            'Moderate = refined sugars, refined oils, common processed additives; '
            'High = artificial sweeteners, synthetic dyes, nitrites, trans fats, controversial preservatives)\n'
            '- "sugar_related": boolean\n'
            '- "animal_derived": boolean\n'
            '- "allergen_tag": one of "milk", "egg", "peanut", "tree nut", "soy", "wheat", "fish", "shellfish", "sesame", or null\n\n'
            f"Ingredients: {json.dumps(ingredient_names)}"
        )
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "response_mime_type": "application/json",
                "thinkingConfig": {"thinkingBudget": 0},
            },
        }
        try:
            data = await asyncio.wait_for(self._post_generate(payload, timeout=7.0), timeout=15.0)
            parsed = json.loads(data["candidates"][0]["content"]["parts"][0]["text"])
            if isinstance(parsed, dict) and "items" in parsed:
                parsed = parsed["items"]
            if not isinstance(parsed, list):
                return {}
            out: Dict[str, Optional[Dict[str, Any]]] = {}
            for item in parsed:
                if isinstance(item, dict) and item.get("tier") in ("Harmless", "Low", "Moderate", "High"):
                    name = str(item.get("name", "")).strip()
                    if name:
                        out[name] = item
            return out
        except Exception:
            return {}

    async def explain_product(
        self,
        score: int,
        items: List[Dict[str, Any]],
        allergen_alerts: List[str],
        profile: Optional[Dict[str, Any]] = None,
    ) -> str:
        """Generates a comprehensive plain-language AI summary for the whole product."""
        high_items = [i["canonical_name"] for i in items if (i.get("tier_applied") or i.get("tier")) == "High"]
        mod_items = [i["canonical_name"] for i in items if (i.get("tier_applied") or i.get("tier")) == "Moderate"]
        low_items = [i["canonical_name"] for i in items if (i.get("tier_applied") or i.get("tier")) == "Low"]

        def _fallback() -> str:
            if score >= 80:
                verdict = "Overall, this product has a clean ingredient profile and is generally safe for regular use."
            elif score >= 50:
                verdict = "Overall, this product has a mixed ingredient profile and is best enjoyed in moderation."
            else:
                verdict = "Overall, this product contains several higher-concern ingredients and is best limited."

            parts = [verdict]
            if low_items:
                parts.append(
                    f"It includes {len(low_items)} low-risk/standard ingredient(s) such as {', '.join(low_items[:4])}."
                )
            if mod_items:
                parts.append(
                    f"Moderate-tier ingredients to watch include {', '.join(mod_items[:4])}."
                )
            if high_items:
                parts.append(
                    f"Higher-concern additives present: {', '.join(high_items[:4])}."
                )
            if allergen_alerts:
                parts.append(
                    f"Allergen alert: matches your saved allergy profile for {', '.join(allergen_alerts)}."
                )
            return " ".join(parts)

        if not self.api_key or self.api_key == "test-key":
            return _fallback()

        ingredient_lines = []
        for item in items[:30]:
            name = item.get("canonical_name") or item.get("raw_name", "unknown")
            tier = item.get("tier_applied") or item.get("tier") or "Unreviewed"
            flags = item.get("flags") or []
            flag_str = f" [{', '.join(flags)}]" if flags else ""
            ingredient_lines.append(f"- {name} ({tier}){flag_str}")

        profile_notes = []
        if profile:
            if profile.get("is_diabetic"):
                profile_notes.append("Diabetic mode enabled")
            if profile.get("is_vegan"):
                profile_notes.append("Vegan mode enabled")
            if profile.get("allergies"):
                profile_notes.append(f"Allergies: {', '.join(profile['allergies'])}")
        profile_str = "; ".join(profile_notes) if profile_notes else "Standard (no dietary restrictions set)"

        prompt = (
            f"You are NutriScan's ingredient explainer. A shopper just scanned a food label.\n"
            f"Safety Score: {score}/100\n"
            f"Dietary Profile: {profile_str}\n"
            f"Allergen Alerts: {', '.join(allergen_alerts) if allergen_alerts else 'None'}\n"
            f"Ingredients:\n" + "\n".join(ingredient_lines) + "\n\n"
            "Write a clear, helpful 3-5 sentence product breakdown (around 90-150 words) for the shopper:\n"
            "1. Give a plain-English overall verdict on whether the product is generally safe for everyday use, "
            "fine occasionally, or best limited.\n"
            "2. Summarize what makes up the bulk of the product (safe/whole ingredients vs. processed additives, sugars, or oils).\n"
            "3. Highlight the main ingredients that raised or lowered the score and any allergen or dietary notes.\n"
            "Never give medical advice or clinical diagnosis."
        )

        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"thinkingConfig": {"thinkingBudget": 0}},
        }

        try:
            data = await self._post_generate(payload, timeout=15.0)
            return data["candidates"][0]["content"]["parts"][0]["text"].strip()
        except Exception:
            return _fallback()
