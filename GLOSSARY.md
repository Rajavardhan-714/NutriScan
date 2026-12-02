# NutriScan Domain Glossary

This glossary defines standard terminology used across NutriScan's codebase, specifications, and issue tracking.

## Core Concepts

### Canonical Ingredient
The standardized, normalized name of an ingredient (e.g., `monosodium glutamate`). All aliases, codes, and translations map to this identifier.

### Ingredient Alias
Alternate representations, commercial names, shorthand, or regulatory codes (e.g., `E621`, `MSG`) associated with a single canonical ingredient.

### Severity Tier
The classification of an ingredient in the knowledge base representing its general health concern:
- **Low**: Minor additives / common ingredients (penalty: 2).
- **Moderate**: Ingredients with known moderate concerns or excessive processing markers (penalty: 8).
- **High**: Ingredients with significant health cautions or high chemical risk (penalty: 20).
- **Uncurated**: Ingested ingredients whose tier has not yet undergone manual team review (`tier == NULL`). Carries penalty 0, flagged with an "Unreviewed" badge, and counts toward Incomplete Analysis.
- **Not in database**: Unrecognized ingredients (penalty: 0, flagged as unknown).

### Safety Score
A transparent, deterministic rule-based score from `0` to `100` calculated from base ingredient penalties and user profile adjustments. **The LLM never calculates or adjusts this score.**

### Dietary Profile
User-defined attributes influencing scoring and alerts:
- **Allergies**: List of canonical allergen tags (see **Canonical Allergen Tag**). Matching ingredients trigger an Allergen Alert and cap the score at 40.
- **Diabetic Toggle**: When active, sugar-related ingredients elevate by one severity tier (e.g., Moderate becomes High).
- **Vegan Toggle**: When active, animal-derived ingredients incur an additional penalty (+15) and receive a "Not vegan" flag.

### Allergen Alert
A high-priority warning shown on the Result screen whenever an ingredient matches an allergy tag in the user's dietary profile.

### Scan
A single submission (photograph or image upload) that progresses through OCR, ingredient parsing, matching, scoring, and explanation.

### Scan Item
An individual extracted ingredient record linked to a scan, retaining its raw text, detected position, canonical ingredient match (if any), applied tier, and flags.

### Nested Ingredient
A constituent ingredient declared within parentheses under a parent ingredient (e.g., `soy lecithin` inside `Milk Chocolate (...)`). Evaluated independently for penalties and alerts while retaining its parent hierarchy.
_Avoid_: Sub-item, child chemical.

### Precautionary Allergen Statement
A label advisory indicating potential cross-contamination (e.g., "May contain traces of...", "Manufactured on shared equipment..."). Treated with the same safety-first rigor as direct ingredients, triggering an Allergen Alert and the 40-point score ceiling.
_Avoid_: May-contain warning, trace alert.

### Incomplete Analysis
An advisory state displayed on the Result screen when 30% or more of extracted ingredients are unrecognized or uncurated in the knowledge base, signalling that a high score reflects lack of data rather than certified safety.

### Pipeline Stage Event
A discrete typed Server-Sent Event (`ocr_extracted`, `ingredients_parsed`, `score_computed`, `explanation_generated`, `completed`, `retake_prompt`, `error`) emitted sequentially as the scan is analyzed, driving progressive UI disclosure.

### Scan Pipeline
The deep execution module that orchestrates vision OCR extraction, zero-storage image discard, recursive parenthetical parsing, deterministic scoring, and flagged explanation generation, yielding typed Pipeline Stage Events.

### Major 9 Allergens
The standardized set of 9 priority food allergens recognized in the dietary profile: Milk, Eggs, Fish, Crustaceans, Tree Nuts, Peanuts, Wheat, Soybeans, and Sesame.
_Avoid_: Custom allergy list, EU 14 (for MVP).

### Canonical Allergen Tag
The single normalized spelling of a Major 9 allergen used for persistence and matching: `milk`, `egg`, `fish`, `shellfish`, `tree nut`, `peanut`, `wheat`, `soy`, `sesame`. Frontend chip ids (`eggs`, `crustaceans`, `tree nuts`, `peanuts`, `soybeans`) and Gemini/Open Food Facts variants are mapped to these tags by `backend/app/domain/allergens.py` before any comparison or storage.
_Avoid_: Comparing raw UI labels or vendor tags directly against each other.

### Sugar-Related Ingredient
An ingredient tagged as containing simple sugars, syrups, or high-glycemic sweeteners. For diabetic profiles, Low-tier sugars escalate to Moderate, and Moderate-tier sugars escalate to High (capped at 20 penalty points).

### Scan Patch
A user-initiated modification to a scan's ingredients list (editing a typo, removing, or adding an item). Evaluated instantly in FastAPI via deterministic rules without re-triggering OCR.

### Two-Stage Matcher
The ingredient matching strategy that resolves extracted text against the knowledge base:
1. **Stage 1 (Exact Lookup)**: Sub-millisecond $O(1)$ dictionary lookup on lowercase trimmed text.
2. **Stage 2 (Word-Boundary Fallback)**: RegEx whole-word boundary scan (`\b<alias>\b`) prioritizing the longest matching alias, preventing false substring captures (e.g., preventing "nuts" from matching inside "peanuts").

### OCR Recall Benchmark
The accuracy evaluation measuring Gemini Vision's ingredient extraction rate against ground-truth items parsed from `data/test_set.csv`. Evaluated with a target threshold of $\ge 90\%$ recall.

### Curator
A certified nutritionist or authorized administrator permitted to review uncurated ingredient records (`tier == NULL`), assign canonical severity tiers, and provide regulatory citations.

### Curation Audit Record
An append-only log of changes made to an ingredient's severity tier, recording the curator ID, timestamp, prior tier, newly assigned tier, and evidence citation URL.

### Curation Queue
A prioritized list of uncurated ingredients ordered by scan frequency and additive category (preservatives, colorants, emulsifiers first), enabling curators to resolve the highest-impact items.

### Curator Token
A pre-shared administrative secret (`X-Admin-Key`) required to authenticate requests to the curation API and access the `/curator` portal interface.

