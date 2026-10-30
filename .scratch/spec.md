# Specification: NutriScan MVP

## Problem Statement

Shoppers managing food allergies, diabetes, or strict vegan diets face immense cognitive load and physical danger in grocery aisles. Food ingredient labels are deliberately dense, printed in tiny fonts, and laden with arcane chemical aliases and regulatory additive numbers (e.g., E-numbers like E621, E150d). Under aisle time pressure, a consumer must manually inspect every item to determine if hidden allergens (such as soy lecithin in milk chocolate), high-glycemic sweeteners, or animal byproducts are present. Making a mistake can cause severe anaphylaxis, diabetic glucose spikes, or violations of ethical diets. Current scanning apps either require barcodes (which often fail for regional or unindexed items) or rely on unverified AI that hallucinates safety ratings and medical advice.

## Solution

NutriScan is an Apple HIG-inspired, mobile-first responsive web application that lets users capture or upload any physical food ingredient label and receive an instant, transparent safety breakdown within seconds. 

The system leverages Gemini Vision to extract raw label text into structured ingredient lists, matches items against a curated knowledge base of additives and allergens, and computes an objective, reproducible 0–100 safety score governed strictly by transparent deterministic rules—never guessed by an AI model. An allergen alert immediately surfaces any ingredient conflicting with the user's dietary profile (capping the score at 40), while Gemini generates concise, plain-English explanations (under 40 words) for flagged items. If an extraction is imperfect, shoppers retain full agency to edit ingredients with immediate, tactile re-scoring and undo.

## User Stories

1. As a shopper in a grocery aisle, I want to capture a photo of an ingredient label using my phone's camera, so that I don't have to manually type dense chemical names into a search engine.
2. As a desktop user, I want to upload an existing label image (JPG or PNG up to 10 MB) via a file picker, so that I can evaluate foods from saved photos or online recipes.
3. As a user attempting to upload an unsupported or oversized file, I want to see an immediate error message, so that I know to upload an appropriate JPG or PNG under 10 MB.
4. As a hungry shopper waiting in an aisle, I want to see results streamed progressively stage by stage (OCR detected, ingredients parsed, score calculated, explanations loaded), so that I am not left staring at a blank loading screen for 5 seconds.
5. As an allergic shopper, I want ingredients inside parentheses (e.g., "Milk Chocolate (sugar, cocoa butter, milk, soy lecithin)") to be unpacked and checked, so that hidden allergens like soy and milk are never overlooked.
6. As a person with severe food allergies, I want precautionary statements ("May contain traces of peanuts", "Manufactured in a facility...") to trigger an Allergen Alert, so that I am warned of dangerous cross-contamination risks.
7. As a shopper with an allergy, I want any allergen match to prominently cap the product's safety score at 40, so that I instantly know the food is unsafe for my dietary profile.
8. As a health-conscious shopper, I want products with both allergens and heavy additive penalties to drop below 40 rather than being inflated to 40, so that the score honestly reflects the food's compound unhealthiness.
9. As a person living with diabetes, I want sugar-related ingredients (e.g. sucrose, corn syrup, dextrose) to automatically elevate by one severity tier, so that my score accurately reflects the metabolic impact on my glucose levels.
10. As a vegan, I want any ingredient derived from animals (e.g. gelatin, carmine, whey) to be flagged with a "Not vegan" badge and penalized, so that I can shop in accordance with my ethical principles.
11. As a general shopper without a special diet, I want to see a baseline 0–100 score based solely on general additive severity, so that I can choose less processed foods with fewer harmful chemicals.
12. As a user reviewing a scan with obscure chemicals, I want ingredients not present in the database to be clearly marked as "Not in database" with 0 penalty, so that the app never presents unverified AI guesses as official safety ratings.
13. As a cautious consumer, I want to see an "Incomplete Analysis" advisory banner if 30% or more of extracted ingredients are absent from the database, so that I do not mistake a lack of data for certified healthiness.
14. As a user reading flagged ingredients, I want a plain-language explanation of 40 words or fewer for each flagged additive, so that I understand what the chemical does and why it was flagged without medical jargon.
15. As a shopper who notices an OCR typo or omitted item, I want to tap an ingredient to edit it, delete it, or add missing ingredients, so that I can correct reading errors on the spot.
16. As a shopper who edited an ingredient, I want the safety score and flags to update within 50 milliseconds, so that my adjustments feel instantaneous and responsive.
17. As a shopper who accidentally deleted an ingredient, I want an immediate Undo action, so that I can restore the previous ingredient state and score without re-scanning.
18. As a user receiving a blurry photo scan yielding fewer than two ingredients, I want to see a clear retake prompt rather than an invalid score, so that I know to take a clearer picture.
19. As any shopper using the application, I want to see a visible non-medical-advice disclaimer on every result screen without scrolling, so that I am reminded that NutriScan informs but does not provide medical diagnoses.
20. As a returning user, I want to open my Scan History, so that I can review previously scanned foods and compare them against new options.
21. As a privacy-conscious user, I want to delete past scans from my history, so that my past purchasing data is permanently removed.
22. As a first-time user, I want to configure my dietary profile once (selecting my specific Major 9 allergies, diabetic toggle, and vegan toggle), so that all subsequent scans are automatically personalized.
23. As a mobile shopper using one hand, I want the bottom navigation, camera action button, and result cards to feature tactile pointer-down feedback and spring-based interactions, so that the application feels fluid and premium like an Apple native app.
24. As a user relying on a screen reader or keyboard navigation, I want all buttons, sliders, and badges to be fully accessible with WCAG 2.1 AA compliant contrast and descriptive labels, so that I can safely navigate the application without visual barriers.

## Implementation Decisions

### Architectural Topology
- **Frontend Client**: Next.js web application utilizing vanilla CSS for styling, system fonts with size-specific tracking, fluid spring animations, and responsive layouts spanning 375px to 1440px.
- **Backend Service**: FastAPI async service exposing REST and Server-Sent Event (SSE) endpoints. Encapsulates parsing, deterministic scoring, knowledge base queries, and Gemini client interactions.
- **Database & Auth**: Supabase PostgreSQL database holding user profiles, scan records, scan items, and the curated ingredient knowledge base with alias tables, secured with Row Level Security (RLS).
- **AI Integration**: Google Gemini Vision API handles multimodal label extraction and succinct plain-language explanations. The AI model is strictly prohibited from computing scores or assigning severity tiers.

### Structured Vision Extraction Seam
- Gemini Vision is prompted to return a strictly typed JSON payload containing:
  - `raw_text`: The verbatim text extracted from the packaging.
  - `extracted_ingredients`: An array of objects each containing `raw_name` and an optional list of `sub_ingredients` (unpacked from parentheses).
- This replaces fragile string-splitting heuristics with structured parenthetical unpacking.

### Deterministic Scoring Formula
- **Base Formula**: `Score = max(0, min(100, 100 - sum(ingredient_penalties)))`.
- **Tiers & Penalties**:
  - `Low`: 2 points
  - `Moderate`: 8 points
  - `High`: 20 points
  - `Not in database`: 0 points (marked unknown)
- **Profile Rules**:
  - **Allergy**: If any ingredient or precautionary statement matches the user's allergy profile, an Allergen Alert is triggered and the final score is clamped: `Score = min(40, max(0, 100 - sum(penalties)))`.
  - **Diabetic**: Ingredients tagged `sugar_related` escalate by one severity tier (`Low` → `Moderate`, `Moderate` → `High`). Ingredients already at `High` remain capped at `High` (20 points).
  - **Vegan**: Ingredients tagged `animal_derived` receive a "Not vegan" flag and add an extra 15-point penalty.
- **Incomplete Analysis Trigger**: If $\ge 30\%$ of extracted ingredients are marked "Not in database", an "Incomplete Analysis" advisory flag is attached to the scan.

### Streaming Protocol & Lifecycle
- `POST /api/scans` initiates the scan record and returns a scan ID.
- `GET /api/scans/{id}/stream` streams Server-Sent Events with typed payloads:
  1. `ocr_extracted`: Returns raw extracted text and extracted ingredient tokens.
  2. `ingredients_parsed`: Returns canonical matched ingredients, tiers, and profile flags.
  3. `score_computed`: Emits the 0–100 score, tier breakdown, allergen alerts, and incomplete warning flags.
  4. `explanation_generated`: Streams plain-language explanation cards for flagged items as Gemini responds.
  5. `completed`: Signals the full scan lifecycle is persisted and closed.

### Local Patch Re-Scoring (<50ms)
- `PATCH /api/scans/{id}/ingredients` receives an updated list of ingredient strings.
- Re-matching against the local knowledge base and re-scoring executes synchronously in FastAPI in memory without invoking external AI.
- Gemini is only called on-demand if a newly added ingredient is flagged and lacks an explanation in cache.

### Privacy & Data Retention
- Uploaded label images are read in memory, sent as a stream to Gemini Vision, and immediately discarded. No images or image blobs are saved to disk or object storage.

## Testing Decisions

### Seam 1: Backend HTTP API Boundary
- **Target**: FastAPI route layer (`/api/scans`, `/api/scans/{id}/stream`, `/api/scans/{id}/ingredients`, `/api/profile`).
- **Strategy**: Test external behavioral contracts against mocked Gemini API client and in-memory test database.
- **Test Criteria**:
  - *Determinism Verification*: Test inputs matching the PRD Section 5 worked example (`sugar`, `palm oil`, `E621`, `E150d`, `soy lecithin`, `natural flavour`) must reproduce exact scores across runs: Baseline = 70, Diabetic = 58, Soy Allergy = 40.
  - *Allergen 100% Pass Rate*: Automated tests must verify 100% detection rate for all Major 9 allergens across direct and precautionary label phrasings.
  - *Compound Clamping*: Tests verify that severe additives reduce an allergic score below 40 (`min(40, 100 - penalties)`).
  - *Patch Latency*: Ingredient editing re-score tests execute in <50ms without invoking Gemini.

### Seam 2: Frontend Client Interaction & SSE Consumer
- **Target**: Next.js client components rendering scan upload, progressive SSE disclosure, result display, and profile settings.
- **Strategy**: Component-level and integration tests driving DOM events with simulated SSE event streams.
- **Test Criteria**:
  - *Progressive Disclosure*: Verify stage-by-stage DOM updates as events arrive (`ocr_extracted` → `score_computed` → `explanation_generated`).
  - *Disclaimer Presence*: Assert non-medical advice notice is rendered in the initial viewport on all Result screens.
  - *Retake Prompt*: Assert that scans with <2 ingredients render the retake alert and suppress the score badge.
  - *Undo Verification*: Trigger ingredient deletion followed by Undo, asserting the previous list and score restore identically.

## Out of Scope

- Native iOS or Android mobile applications (Web responsive only).
- Non-English packaging or multi-language OCR.
- Medical diagnosis, personalized therapy, or clinical treatment advice.
- Persistent storage of uploaded user images.
- Unauthenticated guest scanning (Supabase email login required).
- Barcode scanning or Open Food Facts API integration (deferred to Phase 2).
- Per-ingredient OCR confidence percentages (Phase 2).
- Product side-by-side comparison and healthier alternative recommendations (Phase 2).

## Further Notes

- **Apple HIG Design System**: Interaction mechanics adhere to Apple Human Interface Guidelines: tactile pointer-down feedback, critically damped spring animations (`damping: 1.0`, `response: 0.35s`), subtle backdrop blurs, and strict separation of risk color from semantic icons and text.
- **Regulatory Caution**: Curated database entries are marked with reference source and date; regulatory classifications carry an `[uncertain]` indicator until verified against current FSSAI / FDA public codices.
