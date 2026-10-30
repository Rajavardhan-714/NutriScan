# NutriScan — Product Requirements Document

*Status: Draft v0.1 for review · 22 October 2026*

## 1. Overview and problem

Ingredient labels are dense, full of additive codes and aliases, and written for regulators rather than shoppers. People managing an allergy, diabetes or a vegan diet must decode them under time pressure in a shop aisle. NutriScan lets a user photograph or upload a label and returns, within seconds, each ingredient in plain language, any conflict with their dietary profile, and a 0–100 safety score. It informs; it does not diagnose or give medical advice.

## 2. Target users and top 3 use cases

**Users:** shoppers with food allergies; people monitoring sugar intake (diabetic profile); vegans and vegetarians; curious general shoppers.

1. **Aisle check:** scan a label and see the score and any flags before buying.
2. **Personalise once:** set a dietary profile so every later scan is scored for that person.
3. **Re-check later:** reopen a past scan from History to compare against a new purchase decision.

## 3. Assumptions

| ID | Assumption | Alternative considered | Recommendation |
| --- | --- | --- | --- |
| A1 | Default stack: Next.js frontend, FastAPI backend, Gemini for OCR and explanations, Supabase for auth, history and the ingredient database. | Any other stack. | Keep default; flag any change as a tradeoff. |
| A2 | Labels are in English for the MVP. | Multi-language OCR. | English only; multi-language is out of scope. |
| A3 | The score is computed by transparent rules. The LLM only explains; it never sets or changes a score. | LLM assigns the score. | Rule-based, because it is reproducible and testable. |
| A4 | The ingredient knowledge base is curated by the team from public additive and allergen references. Regulatory status is marked [uncertain] until verified against FSSAI/FDA sources. | Live regulatory API. | Curated table in Supabase. |
| A5 | Login is required (Supabase email auth). | Guest scanning. | Require login; it keeps profile and history simple. |
| A6 | Uploaded images are processed and discarded; only extracted text and results are stored. | Store images. | Do not store images. |
| A7 | Responsive web app, 375px to 1440px. No native app. | Native mobile app. | Web only. |
| A8 | Results are streamed to the client stage by stage (server-sent events). | Single response after completion. | Stream, so results appear progressively. |
| A9 | Initial severity weights in Section 5 are starting values and will be tuned against the test set. | Fixed weights. | Tunable, documented in one config table. |

## 4. Functional requirements

| ID | Requirement | Acceptance criterion (pass/fail) | Phase |
| --- | --- | --- | --- |
| F1 | Capture or upload a label image via device camera or file picker. | JPG and PNG files up to 10 MB are accepted; other types or larger files are rejected with a visible message. | MVP |
| F2 | Extract ingredient text from the image using Gemini. | On a 30-label test set, at least 90% of printed ingredients appear in the extracted text. | MVP |
| F3 | Split the text into ingredients and normalise aliases to a canonical ingredient. | “E621”, “MSG” and “monosodium glutamate” all resolve to the same canonical ingredient in an automated test. | MVP |
| F4 | Match each ingredient to the knowledge base; show a severity tier and a plain-language explanation for each flagged one. | Every flagged ingredient shows a tier and an explanation of 40 words or fewer. Ingredients absent from the database display “Not in database” and receive no LLM-guessed tier. | MVP |
| F5 | Compute a 0–100 safety score using the Section 5 rules. | The same input produces the same score on repeated runs, and the Section 5 worked example reproduces its stated scores. | MVP |
| F6 | Dietary profile: allergies (from a fixed list), diabetic toggle, vegan toggle. | Saving a profile changes score and flags as defined in Section 5; an allergen match raises an alert in 100% of allergen test cases. | MVP |
| F7 | Scan history: list, open and delete past scans. | A finished scan appears in History within 2 seconds; a deleted scan no longer appears after refresh. | MVP |
| F8 | Edit, remove or add ingredients after a misread, with undo. | Editing re-runs analysis and updates the score; Undo restores the previous list and score. | MVP |
| F9 | Show a non-medical-advice notice on every Result screen and a retake prompt when extraction is unreliable. | The notice is visible without scrolling on every Result screen. If extraction yields fewer than 2 ingredients, the retake prompt appears instead of a score. | MVP |
| P1 | Barcode fallback using the Open Food Facts API. | A valid barcode returns an ingredient list when one exists; otherwise a clear “not found” message. | Phase 2 |
| P2 | Per-ingredient OCR confidence score. | Each ingredient shows a confidence value; those below the set threshold show an “uncertain” state. | Phase 2 |
| P3 | Side-by-side comparison of two products. | Two saved scans display scores and flags in one view. | Phase 2 |
| P4 | Healthier alternative suggestions. | Each suggestion cites the ingredient difference that justifies it. | Phase 2 |

## 5. Scoring model

**Inputs:** the normalised ingredient list, each ingredient’s severity tier from the knowledge base, and the user’s dietary profile.

**Base rule:** Score = 100 − sum of ingredient penalties, clamped to 0–100.

| Tier | Penalty (initial, per A9) |
| --- | --- |
| Low | 2 |
| Moderate | 8 |
| High | 20 |
| Not in database | 0 (flagged as unknown) |

**Profile adjustments:**

- **Allergy:** if any ingredient matches a profile allergen, show an allergen alert and cap the score at 40.
- **Diabetic:** ingredients tagged sugar-related move up one tier before penalties are applied.
- **Vegan:** an animal-derived ingredient is flagged “Not vegan” and adds 15 to the penalty total.

**Worked example** (illustrative tiers, not regulatory claims [uncertain]): sugar (Moderate), palm oil (Low), E621 (Moderate), E150d (Moderate), soy lecithin (Low), natural flavour (Low).

| Scenario | Calculation | Score |
| --- | --- | --- |
| No profile | 8 + 2 + 8 + 8 + 2 + 2 = 30 penalty | 70 |
| Diabetic profile | Sugar rises to High (20), so penalty = 42 | 58 |
| Soy allergy | Soy lecithin matches, score capped | 40 and an allergen alert |

The LLM writes the explanation text only, never the tier or score.

## 6. UX and frontend design spec

The design follows Apple’s interface principles translated for the web.

**Interaction and motion**

- **Response:** controls give visual feedback on pointer-down, not on release. Results appear progressively as each pipeline stage completes (A8).
- **Springs:** all touch-driven motion uses interruptible springs and never locks input. Default is critically damped (damping 1.0, response 0.3–0.4 s). Bounce (about 0.8) is allowed only for momentum gestures such as flicking a result card or dragging a sheet.
- **Reduced motion:** with prefers-reduced-motion, springs are replaced by short cross-fades.

**Materials and type**

- **Materials:** translucent surfaces with backdrop blur for navigation and sheets. Fallbacks: opaque surfaces under prefers-reduced-transparency, and defined borders with near-solid backgrounds under prefers-contrast.
- **Typography:** system font. Tracking is size-specific (tight on large headings, near 0 on body). Spacing uses rem so layouts survive larger text sizes.

**Principles applied**

- **Responsibility:** the non-medical-advice notice is always visible; low-confidence extraction shows an explicit uncertain state; an AI explanation is never presented as verified fact.
- **Agency:** misread ingredients can be edited, with undo.
- **Simplicity:** score and top flags first; full ingredient detail one level deeper.
- **Wayfinding:** each screen answers where am I, where can I go, and how do I leave.
- **Accessibility:** colour is never the only risk signal; every risk colour is paired with an icon and a text label.

**Screens**

| Screen | Purpose | Key elements |
| --- | --- | --- |
| Home/Scan | Start a scan. | Camera and upload actions, last scan shortcut, bottom navigation. |
| Result | Score and ingredient breakdown. | Score with label, allergen alerts first, ingredient list sorted by severity, disclaimer, edit control. |
| Ingredient detail | Explain one ingredient. | Canonical name and aliases, tier, plain-language explanation, “Not in database” state. |
| Profile | Set dietary needs. | Allergy picker, diabetic and vegan toggles, saved confirmation. |
| History | Revisit scans. | Date-ordered list, open, delete with undo. |

## 7. System architecture

**Pipeline stages**

| # | Stage | Component | Output |
| --- | --- | --- | --- |
| 1 | Capture and upload | Next.js | Image sent to API |
| 2 | OCR | Gemini | Raw ingredient text |
| 3 | Parse and normalise | FastAPI | Canonical ingredient list |
| 4 | Match | Supabase knowledge base | Tier and flags per ingredient |
| 5 | Score | FastAPI rules (Section 5) | 0–100 score |
| 6 | Explain | Gemini | Plain-language text per flagged ingredient |
| 7 | Persist and stream | Supabase and SSE | Saved scan, progressive results |

**Data model**

| Table | Key fields |
| --- | --- |
| profiles | id, user_id, allergies[], is_diabetic, is_vegan |
| ingredients | id, canonical_name, tier, allergen_tag, animal_derived, sugar_related |
| ingredient_aliases | alias, ingredient_id |
| scans | id, user_id, created_at, raw_text, score, status |
| scan_items | scan_id, position, raw_text, ingredient_id (nullable), tier_applied, flags[] |

**API endpoints**

| Method and path | Purpose |
| --- | --- |
| POST /api/scans | Upload an image and start a scan |
| GET /api/scans/{id}/stream | Stream stage results |
| GET /api/scans | List history |
| GET /api/scans/{id} | Fetch one scan |
| PATCH /api/scans/{id}/ingredients | Edit ingredients and re-run |
| DELETE /api/scans/{id} | Delete a scan |
| GET, PUT /api/profile | Read and save the dietary profile |

## 8. Non-functional requirements

- **Latency:** first result stage within 3 s and full result within 8 s for 95% of single-label scans on a typical mobile connection (target, to be validated).
- **OCR accuracy:** at least 90% ingredient recall on the 30-label test set.
- **Privacy:** images are not stored (A6); data is limited to what the profile and history need; users can delete scans, and Supabase row-level security restricts each user to their own rows.
- **Accessibility:** WCAG 2.1 AA contrast; full keyboard operation; Lighthouse accessibility score of 90 or higher.
- **Responsiveness:** usable from 375px to 1440px with no horizontal scroll.

## 9. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| OCR misreads a label | Edit-and-undo (F8); retake prompt (F9); test set to track accuracy. |
| LLM hallucination | The LLM never sets tiers or scores (A3); unknown ingredients show “Not in database”. |
| Outdated or wrong additive data | Curated knowledge base with a recorded source and date per row; regulatory claims marked [uncertain] until verified. |
| Liability from health-adjacent output | Persistent non-medical-advice notice; wording informs rather than advises. |
| Missed allergen | Allergen cases are tested at 100% pass; alerts take priority on the Result screen. |

## 10. Success metrics

- At least 90% ingredient recall on the 30-label test set.
- 100% of allergen test cases raise an alert.
- Full result within 8 s for 95% of test scans.
- Lighthouse accessibility score of 90 or higher on all five screens.
- Five test users each complete scan, profile setup and history review without help.

## 11. Out of scope

- Native mobile apps.
- Languages other than English.
- Medical advice, diagnosis or treatment recommendations.
- Storing uploaded images.
- Guest (logged-out) use.
- Social features, sharing and user-submitted ingredient data.
- Any item listed as Phase 2 until the MVP is accepted.

## 12. Milestones

1. **Knowledge base and parser:** curated ingredients and aliases loaded; F3 and F5 logic built. *Verify:* automated tests pass for alias resolution and the Section 5 worked example.
2. **Pipeline end to end:** upload, OCR, match, score, explain, stream. *Verify:* the 30-label test set meets the OCR and latency targets.
3. **Frontend and profile:** the five screens built to the Section 6 spec, with profile-driven scoring. *Verify:* responsive checks at 375px and 1440px, and the accessibility score target.
4. **History, edit and hardening:** history, edit with undo, disclaimer and retake states, privacy rules. *Verify:* all MVP acceptance criteria in Section 4 pass.
