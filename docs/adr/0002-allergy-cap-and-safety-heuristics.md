# 2. Allergy Score Cap and Safety Heuristics

Date: 2026-10-22

## Status

Accepted

## Context

The base scoring model calculates `Score = 100 - sum(penalties)`. In Round 1 grilling, several safety-critical edge cases were identified:
1. When allergens match, how does the 40-point cap interact with high additive penalties?
2. How should precautionary / cross-contamination warnings ("May contain traces of...") be scored?
3. How should labels with a high proportion of uncataloged ingredients ("Not in database") be communicated?

## Decision

1. **Non-Inflating Allergy Cap**:
   - The allergy cap is formulated as `Score = min(40, max(0, 100 - total_penalties))`.
   - If additive penalties total 20 points, the score is `min(40, 80) = 40`.
   - If additive penalties total 75 points, the score is `min(40, 25) = 25`. The presence of an allergen never artificially elevates a low score.

2. **Precautionary Statements as Direct Alerts**:
   - Precautionary statements ("May contain...", "Manufactured in a facility...") trigger an Allergen Alert and apply the 40-point score ceiling. A "Traces / Shared Facility" badge is attached to distinguish from direct ingredients.

3. **Incomplete Analysis Threshold**:
   - If $\ge 30\%$ of extracted ingredients are marked "Not in database", an "Incomplete Analysis" advisory banner is displayed on the Result screen to prevent users from assuming an uncataloged chemical is safe.

4. **Recursive Nested Ingredient Scoring**:
   - Sub-ingredients inside parentheses (e.g. `Milk Chocolate (cocoa, sugar, milk)`) are recursively flattened and scored individually, ensuring no hidden allergens or sugars bypass detection.

## Consequences

- Allergy detection prioritizes absolute user safety over tolerance for trace warnings.
- The scoring engine remains strictly reproducible and mathematically bounded.
- The UI transparently indicates database coverage limits.
