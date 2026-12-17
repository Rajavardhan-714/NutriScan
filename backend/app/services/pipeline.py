import asyncio
import re
from typing import AsyncGenerator, Dict, List, Optional
from pydantic import BaseModel

from backend.app.domain.knowledge_base import KnowledgeBase, default_knowledge_base
from backend.app.domain.models import DietaryProfile, ParsedItem, SeverityTier
from backend.app.domain.parser import IngredientParser
from backend.app.domain.scoring import ScoringEngine
from backend.app.repositories.scan_repository import (
    SupabaseScanRepository,
    scan_repository as default_scan_repository,
)
from backend.app.services.gemini import GeminiVisionClient
from backend.app.services.profile_store import ProfileStore, profile_store as default_profile_store
from backend.app.services.scan_store import ScanStore, scan_store as default_scan_store


class PipelineEvent(BaseModel):
    event_type: str
    data: dict


class ScanPipeline:
    """Deep module orchestrating the 5-stage scan analysis pipeline.
    
    Encapsulates Gemini vision OCR, zero-storage image discard, parenthetical
    ingredient parsing, deterministic rule-based scoring, and flagged explanations.
    """

    def __init__(
        self,
        scan_store: Optional[ScanStore] = None,
        gemini_client: Optional[GeminiVisionClient] = None,
        parser: Optional[IngredientParser] = None,
        scoring_engine: Optional[ScoringEngine] = None,
        profile_store: Optional[ProfileStore] = None,
        knowledge_base: Optional[KnowledgeBase] = None,
        scan_repository: Optional[SupabaseScanRepository] = None,
    ):
        kb = knowledge_base or default_knowledge_base
        self.kb = kb
        self.scan_store = scan_store or default_scan_store
        self.gemini_client = gemini_client or GeminiVisionClient()
        self.parser = parser or IngredientParser(kb)
        self.scoring_engine = scoring_engine or ScoringEngine(kb)
        self.profile_store = profile_store or default_profile_store
        self.scan_repository = (
            scan_repository if scan_repository is not None else default_scan_repository
        )

    def _extract_from_raw_text(self, raw_text: str) -> List[dict]:
        """Parse pre-populated raw ingredient text into the OCR-extracted item structure."""
        cleaned = re.sub(r"^\s*ingredients\s*:\s*", "", raw_text.strip(), flags=re.IGNORECASE)
        tokens = self.parser._split_top_level(cleaned)
        extracted: List[dict] = []
        for token in tokens:
            token = token.strip()
            if not token:
                continue
            match = re.match(r"^([^(]+)\((.+)\)$", token)
            if match:
                parent_name = match.group(1).strip()
                sub_text = match.group(2).strip()
                if re.fullmatch(r"\d+(?:[.,]\d+)?\s*%", sub_text):
                    extracted.append({"raw_name": parent_name, "sub_ingredients": []})
                else:
                    sub_tokens = [s.strip() for s in self.parser._split_top_level(sub_text) if s.strip()]
                    extracted.append({"raw_name": parent_name, "sub_ingredients": sub_tokens})
            else:
                extracted.append({"raw_name": token, "sub_ingredients": []})
        return extracted

    async def stream_scan(
        self,
        scan_id: str,
        profile: Optional[DietaryProfile] = None,
        user_id: Optional[str] = None,
    ) -> AsyncGenerator[PipelineEvent, None]:
        scan = self.scan_store.get_scan(scan_id)
        if not scan:
            yield PipelineEvent(event_type="error", data={"detail": "Scan not found"})
            return

        effective_user_id = user_id or getattr(scan, "user_id", None)
        active_profile = profile if profile is not None else self.profile_store.get_profile()

        try:
            # Stage 1: Zero-storage privacy invariant - discard raw image bytes immediately
            image_bytes = scan.image_bytes
            mime_type = scan.mime_type
            self.scan_store.discard_image(scan.id)

            # Stage 2: Vision OCR extraction (skipped if raw_text is already populated)
            if scan.raw_text and scan.raw_text.strip():
                raw_text = scan.raw_text
                extracted = self._extract_from_raw_text(raw_text)
            else:
                ocr_data = await self.gemini_client.extract_ingredients(image_bytes, mime_type)
                raw_text = ocr_data.get("raw_text", "")
                extracted = ocr_data.get("extracted_ingredients", [])

            yield PipelineEvent(
                event_type="ocr_extracted",
                data={"raw_text": raw_text, "extracted_count": len(extracted)},
            )

            # Validation: Retake prompt if fewer than 2 ingredients detected
            if len(extracted) < 2:
                yield PipelineEvent(
                    event_type="retake_prompt",
                    data={
                        "message": "Fewer than 2 ingredients were detected. Please retake a clearer photo of the ingredient list.",
                        "raw_text": raw_text,
                    },
                )
                return

            # Stage 3: Parse parentheticals and normalize ingredients
            parsed_items: List[ParsedItem] = []
            for item_data in extracted:
                raw_name = item_data.get("raw_name", "")
                sub_ings = item_data.get("sub_ingredients", [])
                if (
                    len(sub_ings) == 1
                    and sub_ings[0].strip().lower().startswith(("from ", "of ", "derived from "))
                ):
                    combined = f"{raw_name.strip()} ({sub_ings[0].strip()})" if raw_name.strip() else sub_ings[0].strip()
                    parsed_items.append(self.parser.parse_item(combined))
                elif sub_ings:
                    for sub in sub_ings:
                        parsed_items.append(self.parser.parse_item(sub, parent=raw_name))
                else:
                    parsed_items.append(self.parser.parse_item(raw_name))

            # Emit parsed ingredients immediately and compute a deterministic score
            # from the current knowledge base. Unreviewed ingredients are classified
            # afterwards so the first score is never held hostage by a Gemini call.
            yield PipelineEvent(
                event_type="ingredients_parsed",
                data={"items": [item.model_dump() for item in parsed_items]},
            )

            # Stage 4a: Immediate deterministic scoring (provisional if unknowns exist)
            try:
                scan_result = self.scoring_engine.calculate_score(parsed_items, profile=active_profile)
            except ValueError as ve:
                if str(ve) == "no_ingredients":
                    yield PipelineEvent(
                        event_type="retake_prompt",
                        data={
                            "message": "No ingredients were detected. Please retake a clearer photo of the ingredient list.",
                            "raw_text": raw_text,
                        },
                    )
                    return
                raise
            scan.raw_text = raw_text
            scan.result = scan_result

            needs_review = [
                it for it in parsed_items
                if it.tier in (SeverityTier.UNCURATED, SeverityTier.UNKNOWN)
                and "Precautionary / Traces" not in it.flags
            ]

            yield PipelineEvent(
                event_type="score_computed",
                data={**scan_result.model_dump(), "provisional": bool(needs_review)},
            )

            # Stage 3b: Batch-classify any remaining Unreviewed/Unknown items via Gemini
            # in the background after the provisional score is visible, update the
            # in-memory KnowledgeBase, and persist new entries in the background.
            if needs_review:
                unique_unknown_names = list({it.canonical_name for it in needs_review})
                has_custom_single = "classify_ingredient" in getattr(self.gemini_client, "__dict__", {})
                if has_custom_single or not hasattr(self.gemini_client, "classify_ingredients_batch"):
                    cls_sem = asyncio.Semaphore(5)

                    async def _classify_one(name: str):
                        async with cls_sem:
                            return name, await self.gemini_client.classify_ingredient(name)

                    cls_results = dict(await asyncio.gather(*[_classify_one(n) for n in unique_unknown_names]))
                else:
                    cls_results = await self.gemini_client.classify_ingredients_batch(unique_unknown_names)

                to_persist = []
                for it in needs_review:
                    res = cls_results.get(it.canonical_name)
                    if isinstance(res, dict) and res.get("tier") in ("Harmless", "Low", "Moderate", "High"):
                        tier_enum = SeverityTier(res["tier"])
                        saved = self.kb.save_gemini_classification(
                            canonical_name=it.canonical_name,
                            tier=tier_enum,
                            sugar_related=bool(res.get("sugar_related")),
                            animal_derived=bool(res.get("animal_derived")),
                            allergen_tag=res.get("allergen_tag"),
                            persist=False,
                        )
                        it.tier = saved.tier
                        it.sugar_related = saved.sugar_related
                        it.animal_derived = saved.animal_derived
                        if saved.allergen_tag and not it.allergen_tag:
                            it.allergen_tag = saved.allergen_tag
                        to_persist.append(saved)

                if to_persist:
                    async def _persist_all(items_to_save):
                        await asyncio.to_thread(self.kb.persist_ingredients_to_supabase, items_to_save)

                    asyncio.create_task(_persist_all(to_persist))

                # Re-score with the newly classified tiers and emit the final score.
                scan_result = self.scoring_engine.calculate_score(parsed_items, profile=active_profile)
                scan.result = scan_result
                yield PipelineEvent(
                    event_type="score_computed",
                    data={**scan_result.model_dump(), "provisional": False},
                )

            # Trigger background scan frequency tracking (0 shopper latency overhead)
            for item in scan_result.items:
                matched_ing = self.kb.find_ingredient(item.canonical_name)
                if matched_ing:
                    self.kb.increment_scan_frequency(matched_ing.id)

            # Stage 5: Explain all unique ingredients (batched) + overall product summary
            explanations: Dict[str, str] = {}
            unique_items: List[ParsedItem] = []
            seen_names = set()
            for item in scan_result.items:
                if item.canonical_name not in seen_names:
                    seen_names.add(item.canonical_name)
                    unique_items.append(item)

            has_custom_explain = "explain_ingredient" in getattr(self.gemini_client, "__dict__", {})
            product_summary_task = self.gemini_client.explain_product(
                score=scan_result.score,
                items=[i.model_dump() for i in scan_result.items],
                allergen_alerts=scan_result.allergen_alerts,
                profile=active_profile.model_dump(),
            )

            if not has_custom_explain and hasattr(self.gemini_client, "explain_ingredients_batch"):
                batch_pairs = [
                    (it.canonical_name, (it.tier_applied or it.tier).value)
                    for it in unique_items
                ]
                batch_map, product_summary = await asyncio.gather(
                    self.gemini_client.explain_ingredients_batch(batch_pairs),
                    product_summary_task,
                )
                expl_results = [
                    (
                        it.canonical_name,
                        (it.tier_applied or it.tier).value,
                        batch_map.get(
                            it.canonical_name,
                            f"{it.canonical_name} is a whole or neutral ingredient with no safety penalty.",
                        ),
                    )
                    for it in unique_items
                ]
            else:
                sem = asyncio.Semaphore(5)

                async def _explain_one(item: ParsedItem):
                    tier_val = (item.tier_applied or item.tier).value
                    if tier_val == "Harmless":
                        return item.canonical_name, tier_val, f"{item.canonical_name} is a whole or neutral ingredient with no safety penalty."
                    async with sem:
                        expl = await self.gemini_client.explain_ingredient(item.canonical_name, tier_val)
                    return item.canonical_name, tier_val, expl

                expl_results, product_summary = await asyncio.gather(
                    asyncio.gather(*[_explain_one(it) for it in unique_items]),
                    product_summary_task,
                )
            for ing_name, tier_val, expl in expl_results:
                explanations[ing_name] = expl
                yield PipelineEvent(
                    event_type="explanation_generated",
                    data={
                        "ingredient": ing_name,
                        "tier": tier_val,
                        "explanation": expl,
                    },
                )

            explanations["__product_summary__"] = product_summary
            yield PipelineEvent(
                event_type="explanation_generated",
                data={
                    "ingredient": "__product_summary__",
                    "tier": "Product",
                    "explanation": product_summary,
                },
            )

            # Stage 6: Update scan record & complete
            scan.status = "completed"
            scan.raw_text = raw_text
            scan.result = scan_result
            scan.explanations = explanations
            if effective_user_id and not getattr(scan, "user_id", None):
                scan.user_id = effective_user_id

            if self.scan_repository and effective_user_id:
                self.scan_repository.save_completed_scan(scan, user_id=effective_user_id)

            yield PipelineEvent(
                event_type="completed",
                data={"scan_id": scan.id, "score": scan_result.score},
            )

        except Exception as e:
            yield PipelineEvent(event_type="error", data={"detail": str(e)})
