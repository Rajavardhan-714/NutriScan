# 3. Vision Extraction Seam and Local Patch Re-Scoring

Date: 2026-10-22

## Status

Accepted

## Context

In Round 2 grilling, two crucial performance and architecture seams were settled:
1. **Gemini Vision OCR vs Normalization**: Food label text contains nested parentheses, irregular punctuation, and multiple languages. Splitting by comma naively breaks when an ingredient has nested commas (e.g. `chocolate (sugar, cocoa butter, milk)`).
2. **User Ingredient Edits (F8)**: When a user fixes an OCR misread or typo, re-invoking the full Gemini pipeline introduces high latency (3-8 seconds) and unnecessary API cost.
3. **Allergen Taxonomy**: Establishing a clear, fixed allergen list for profiles.

## Decision

1. **Structured JSON Extraction from Gemini**:
   - Gemini Vision is prompted with structured JSON schema output:
     ```json
     {
       "raw_text": "...",
       "extracted_ingredients": [
         { "raw_name": "Milk Chocolate", "sub_ingredients": ["sugar", "cocoa butter", "milk", "soy lecithin"] },
         { "raw_name": "Palm Oil", "sub_ingredients": [] }
       ]
     }
     ```
   - This eliminates fragile manual comma-splitting heuristics while guaranteeing parent-child relationship extraction.

2. **Instant Local Patch Re-Scoring (<50ms)**:
   - When a user adds, removes, or modifies an ingredient via `PATCH /api/scans/{id}/ingredients`, FastAPI matches against the local Supabase knowledge base and calculates the score entirely in-process.
   - Gemini is only invoked on demand if an un-cached flagged ingredient requires a fresh plain-language explanation.

3. **FDA Major 9 Standard**:
   - Dietary profiles support the FDA Major 9 allergens: Milk, Eggs, Fish, Crustacean Shellfish, Tree Nuts, Peanuts, Wheat, Soybeans, Sesame.

## Consequences

- Label parsing is robust against complex parenthetical and multilingual formats.
- Ingredient edits provide immediate tactile feedback on the UI (<50ms response) with full undo capability.
- API costs and latency are strictly bounded.
