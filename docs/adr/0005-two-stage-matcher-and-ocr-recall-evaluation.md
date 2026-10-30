# 5. Two-Stage Matcher and OCR Recall Evaluation

Date: 2026-10-30

## Status

Accepted

## Context

Ingredient matching in NutriScan needs to cross-reference extracted strings against 7,914 aliases in the in-memory knowledge base. Pure exact string matching fails when packages include branding or descriptive adjectives (e.g., "pure cane sugar" vs "cane sugar"). Conversely, naive substring matching (`alias in text`) introduces critical safety hazards, such as false-positive allergen alerts or misidentifications (e.g. matching "nuts" inside "peanuts", or "oil" inside "boiled").

Additionally, PRD Section 8 defines a quantitative accuracy bar: *"OCR accuracy: at least 90% ingredient recall on the 30-label test set."* An objective, automated benchmark is required to track model performance against this requirement.

## Decision

1. **Two-Stage Matching Architecture**:
   - **Stage 1 (Exact Match):** The input ingredient string is lowercased and stripped of leading/trailing punctuation. An $O(1)$ dictionary lookup checks `alias_map`. If found, matching completes in under 1 microsecond.
   - **Stage 2 (Word-Boundary Fallback):** If Stage 1 misses, the matcher scans pre-sorted aliases (longest first) against the input text using word-boundary matching (`\b<alias>\b`). This accommodates descriptive prefixes/suffixes while strictly preventing substring collisions.

2. **Ground Truth Definition for OCR Benchmark**:
   - Ground truth ingredient lists for [`data/test_set.csv`](data/test_set.csv) are generated deterministically by applying `parse_ingredient_hierarchy()` to the verbatim `ingredients_text` column.
   - Benchmark recall is computed as the fraction of ground truth items successfully returned in Gemini's structured `extracted_ingredients` output.

3. **Admin Refresh Seam**:
   - The knowledge base exposes an async `reload()` method called at server startup and bound to `POST /api/admin/reload-knowledge-base`, allowing live cache refreshes from Supabase without application restarts.

## Consequences

- Matcher execution is deterministic, extremely fast ($< 2\text{ms}$ worst case), and free of false-positive substring hazards.
- The 90% OCR recall threshold is tracked with automated, reproducible test tooling.
- Database changes made in Supabase can be deployed to live memory on demand.
