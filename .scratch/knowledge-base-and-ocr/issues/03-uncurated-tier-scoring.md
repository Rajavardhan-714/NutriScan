# 03: Uncurated Tier Scoring Integration & Incomplete Analysis Advisory

**What to build:**
Deterministic scoring support for uncurated data. Ingested ingredients with `tier == NULL` incur 0 penalty points and receive an "Unreviewed" badge in scan items and SSE events. If 30% or more of extracted ingredients in a scan are unreviewed (`tier == NULL`) or unknown, the result score includes `is_incomplete_analysis = True` to warn users that high scores reflect missing curation data rather than certified safety.

**Blocked by:** 02-two-stage-matcher.md

**Status:** closed

- [x] Uncurated ingredients (`tier is None`) incur 0 base penalty points
- [x] User profile flags (allergens, vegan, diabetic) continue to evaluate on uncurated items if tags are present
- [x] `is_incomplete_analysis` flag is set to `True` when $\ge 30\%$ of items are uncurated or unrecognized
- [x] Existing scoring tests and allergen caps remain 100% compliant with ADR 0001 & 0002
