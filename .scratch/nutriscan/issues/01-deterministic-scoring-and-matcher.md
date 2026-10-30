# 01: Core Deterministic Scoring & Knowledge Base Matcher

**What to build:** An end-to-end deterministic ingredient matching and safety scoring engine. Given raw ingredient strings and an optional dietary profile, it resolves aliases to canonical ingredients, evaluates nested parenthetical ingredients, and calculates a 0–100 safety score strictly governed by transparent rules.

**Blocked by:** None (can start immediately)

**Status:** completed

- [x] Resolves ingredient aliases (e.g., "E621", "MSG") to their canonical ingredient ("monosodium glutamate") in automated tests.
- [x] Recursively unpacks nested ingredients in parentheses (e.g., "Milk Chocolate (sugar, cocoa, milk, soy lecithin)") and evaluates each sub-ingredient independently while retaining parent hierarchy.
- [x] Computes base 0–100 safety score from severity penalties: Low (-2), Moderate (-8), High (-20), and Unknown (0).
- [x] Accurately reproduces the PRD Section 5 worked example: sugar, palm oil, E621, E150d, soy lecithin, natural flavour produces Baseline: 70, Diabetic: 58, Soy allergy: 40 + allergen alert.
- [x] Implements the non-inflating allergy cap formula `Score = min(40, max(0, 100 - sum(penalties)))` so heavy additive penalties reduce the score below 40.
- [x] Elevates sugar-related ingredients by one severity tier for diabetic profiles, capping at High tier (20 penalty points).
- [x] Adds a 15-point penalty and "Not vegan" flag to animal-derived ingredients when the vegan toggle is active.
- [x] Flags scans with $\ge 30\%$ uncataloged ingredients with an "Incomplete Analysis" advisory state.
