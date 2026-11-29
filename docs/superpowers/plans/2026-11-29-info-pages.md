# NutriScan Public Info Pages (`/how-it-works` & `/terms`) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add two public, static, server-rendered informational pages (`/how-it-works` and `/terms`) with a shared `InfoPageShell` and minimal `SiteFooter` (also added to the home page `/`), strictly matching NutriScan's `@theme` design tokens and tracing every factual claim to backend code.

**Architecture:** Extract a reusable `SiteFooter` component (rendered by both `InfoPageShell` and `frontend/src/app/page.tsx`) and an `InfoPageShell` component (top bar with NutriScan wordmark linking `/` + `"Back to scanner"` link, `max-w-[720px]` `<main>`, and `<SiteFooter />`). Implement `/how-it-works` and `/terms` as static Next.js App Router Server Components using only `@theme` tokens (`Cream`, `Sand`, `Deep Teal`, `Muted Teal`, `Tangerine`, `Leaf`, `Honey Yellow`), semantic landmarks (`header`, `main`, `footer`), and accessible controls (`>= 44px` tap targets, `2px` Tangerine focus rings, `<= 65ch` prose measure, non-color-only tier indicators).

**Tech Stack:** Next.js 16.4.6 (App Router, Turbopack, Cache Components), React 19.3.0, TypeScript 5, Tailwind CSS v4 (`@theme`).

**Starting Git HEAD:** `8577f62ace387c5064b5c52e8439d2acce7f3144`

---

## Global Constraints

- Scope: work ONLY in `frontend/src/` and `docs/superpowers/` (plus QA screenshots in `docs/qa/info-pages/` if Playwright/Chrome are available). Do NOT modify `backend/`, `.env*`, `package-lock.json`, Supabase config, auth code, `layout.tsx`, or scoring logic.
- No new dependencies. No Stitch screens. No `Date.now()`, `Math.random()`, or `new Date()` during server render (Cache Components compatibility).
- Tokens only from `frontend/src/app/globals.css` `@theme`: `Cream` (`#F7FAF7`), `Sand` (`#F3E9D2`), `Deep Teal` (`#0B3B3C`), `Muted Teal` (`#1E4A48`), `Tangerine` (`#C7421D`), `Leaf` (`#6BBF59`), `Honey Yellow` (`#F2B134`). No raw hex colors in components, no `red-*` / non-token color classes, no raw `fetch(`, no emoji, flat surface style, Inter via `next/font`.
- Visual conventions: eyebrow label (`12px` uppercase, `0.14em` tracking, short leading rule `w-5 h-0.5 bg-tangerine`), `bg-sand` panels with `rounded-card` (`28px`) and `border border-[rgba(11,59,60,0.08)]`.
- Accessibility: one `<h1>` per page, logical heading order (`h1` -> `h2` -> `h3`), `<header>`, `<main>`, `<footer>` landmarks, `max-w-[65ch]` on body prose, `min-h-[44px]` tap targets, `focus-visible:ring-2 focus-visible:ring-tangerine`, `>= 4.5:1` contrast (`text-deep-teal` / `text-muted-teal` on `bg-cream` / `bg-sand`; never `text-tangerine` on `bg-deep-teal`), tier indicators with dot shape + text label (hollow for Unreviewed, dashed for Unknown, filled for Low/Moderate/High), zero horizontal overflow at `375px`, `motion-reduce:` safe transitions only.

---

## Step 0: Ground-Truth Claims Table (`claim -> file:line`)

Every factual statement on `/how-it-works` and `/terms` is traced to the read-only backend code below:

| # | Claim | Code Trace (`file:line`) |
|---|---|---|
| 1 | Accepted upload formats are JPG and PNG (`image/jpeg`, `image/png`, `image/jpg`), max 10 MB (`10 * 1024 * 1024` bytes). | `backend/app/api/scans.py:36-37,56-68` |
| 2 | Uploaded raw photo bytes are held in memory only while the scan runs (`ScanStore` -> local `image_bytes` passed to `extract_ingredients` -> `discard_image(scan.id)` clears `ScanStore` reference) and are never written to the database or disk. | `backend/app/api/scans.py:63,71-75`; `backend/app/services/scan_store.py:18-20,49-52`; `backend/app/services/pipeline.py:66-73`; `backend/app/repositories/scan_repository.py:52-67` |
| 3 | OCR and vision extraction use Google Gemini (`GeminiVisionClient` calling `generativelanguage.googleapis.com/v1beta` across `gemini-3-flash-preview`, `gemini-3.1-flash-lite-preview`, `gemini-2.5-flash`). | `backend/app/services/gemini.py:19,30-38,57-99` |
| 4 | Gemini extracts `raw_text` and structured `extracted_ingredients` (unpacking nested parenthetical sub-ingredients). | `backend/app/services/gemini.py:72-82`; `backend/app/services/pipeline.py:72-74,93-101` |
| 5 | If fewer than 2 ingredients are detected (or none after parsing), the pipeline emits a `retake_prompt` asking for a clearer photo. | `backend/app/services/pipeline.py:81-90,143-153` |
| 6 | Five severity tiers and fixed penalties: `Low` = `2`, `Moderate` = `8`, `High` = `20`, `Unreviewed` = `0`, `Not in database` (displayed as Unknown) = `0`. | `backend/app/domain/models.py:6-20` |
| 7 | Base score formula is `max(0, min(100, 100 - total_penalties))`, clamping the result to `0..100`. | `backend/app/domain/scoring.py:76-77` |
| 8 | Allergen cap: if any ingredient's `allergen_tag` matches the user's selected allergies AND `base_score > 40`, `cap_applied` is `True` and `final_score` is capped at `40` (`min(40, base_score)`). If `base_score <= 40`, the cap does not raise the score. | `backend/app/domain/scoring.py:64-67,79-81` |
| 9 | Diabetic profile rule: when `profile.is_diabetic` is enabled and `item.sugar_related` is true, `Low` moves up to `Moderate` (penalty 8) and `Moderate` moves up to `High` (penalty 20). `High`, `Unreviewed`, and `Not in database` do not move. | `backend/app/domain/scoring.py:45-55` |
| 10 | Vegan profile rule: when `profile.is_vegan` is enabled and `item.animal_derived` is true, **each** matching animal-derived item adds `+15` to its penalty (per item, not once per scan) and receives the `"Not vegan"` flag. | `backend/app/domain/scoring.py:57-61` |
| 11 | Incomplete analysis threshold: if `unknown_count / len(items) >= 0.30` (30% or more of ALL ingredients on the list), `incomplete_analysis` is `True`. `unknown_count` counts items whose original `tier` is `Not in database` (displayed as `Unknown`) or `Unreviewed`, excluding `"may contain"` (`"Precautionary / Traces"`) items. | `backend/app/domain/scoring.py:39-40,83-88`; `backend/app/domain/models.py:10-11` |
| 12 | What the AI does and does not do: `ScoringEngine` calculates the 0–100 score deterministically from rules. For ingredients not in the database yet (`Unreviewed` / `Not in database`, excluding precautionary/traces), Stage 3b calls `classify_ingredient` (`gemini.py:201-228`) and `save_gemini_classification` (`knowledge_base.py:285-337`), writing `id`, `canonical_name`, `tier` (`Low`, `Moderate`, or `High`), `allergen_tag`, `animal_derived`, and `sugar_related` to the knowledge base (`pipeline.py:116-134`) before `ScoringEngine.calculate_score` runs (`pipeline.py:143`), and `ScoringEngine` (`scoring.py:37-74`) uses those fields on current and future scans. Gemini also writes plain-English explanations (`explain_ingredient`, `explain_product`) without calculating the score. | `backend/app/services/pipeline.py:103-143,166-209`; `backend/app/services/gemini.py:179-240`; `backend/app/domain/knowledge_base.py:285-337`; `backend/app/domain/scoring.py:16-97` |
| 13 | Users can edit, remove, or add ingredients after a scan (recomputing score deterministically with `ScoringEngine`) and undo edits. | `backend/app/api/scans.py:117-120` (and `PATCH /api/scans/{scan_id}/ingredients` + undo) |
| 14 | What IS stored per signed-in user in Supabase: completed scan metadata (`id`, `user_id`, `created_at`, `status`, `raw_text`, `score`, `mime_type` — no `image_bytes`), parsed `scan_items` (`raw_name`, `canonical_name`, `tier_applied`, `flags`, `penalty`, `allergen_tag`, `animal_derived`, `sugar_related`, `parent`), `scan_explanations` (`canonical_name`, `explanation`, `tier`), and user `profiles` (`user_id`, `allergies` validated against FDA Major 9, `is_diabetic`, `is_vegan`, `updated_at`). | `backend/app/repositories/scan_repository.py:52-130`; `backend/app/repositories/profile_repository.py:56-79` |
| 15 | Supported allergen tags in user profiles are the FDA Major 9: Milk, Eggs, Fish, Crustaceans, Tree Nuts, Peanuts, Wheat, Soybeans, Sesame. | `backend/app/repositories/profile_repository.py:61-65` |
| 16 | `GeminiVisionClient.explain_ingredient` explicitly instructs the model: `"Never give medical advice or a clinical diagnosis."` | `backend/app/services/gemini.py:186` |

### Claims Intentionally Omitted (Untraced in Code)
- **"It does not score nutrition amounts (calories, sodium, sugar grams, serving size)"**: *Left out as a hard claim* or phrased strictly as what the pipeline *does* parse (`raw_text` -> `extracted_ingredients` list of ingredient names, not Nutrition Facts tables), because `scoring.py` operates solely on `ParsedItem` ingredient names/tiers rather than nutrition-panel values.
- **Account deletion capability**: Not verified in `profile_repository.py` or `api/profile.py` (no self-serve account-deletion endpoint observed), so `/terms` uses a placeholder `[ACCOUNT DELETION / CONTACT]` rather than claiming self-serve deletion exists.
- **Exact retention period / hosting region / legal entity / GDPR statement / Last updated date**: Not present in code; replaced with bracketed placeholders or omitted per instructions.
- **Whether Gemini API retains transient request logs under Google's terms**: External provider policy not verifiable in repo code; stated only that NutriScan sends image bytes to the Gemini API for extraction and does not store the photo itself.

### Worked Example Verification
Verified by running `backend/app/domain/scoring.py` (`ScoringEngine().calculate_score(items)`) on the exact 10 ingredients:
- Rolled oats (`Low`, `2`) + Cane sugar (`Low`, `2`) + Almonds (`Moderate`, `8`) + Honey (`Moderate`, `8`) + Soy lecithin (`Low`, `2`) + Dried milk (`Moderate`, `8`) + Wheat flour (`Low`, `2`) + Hydrogenated oil (`High`, `20`) + Natural flavor (`Unreviewed`, `0`) + Spice extract (`Not in database`, `0`)
- `penalty_total = 52`, `score = 48`, `incomplete_analysis = False` (`2/10 = 20% < 30%`).

### Bracketed Placeholders on `/terms`
- `[PROJECT TITLE]`
- `[INSTITUTION OR MAINTAINER NAME]`
- `[CONTACT EMAIL]`
- `[JURISDICTION]`
- `[EFFECTIVE OR LAST UPDATED DATE]`

---

## Assumptions
1. `Panel` and `Alert` in `frontend/src/app/components/ui/` currently have `'use client'` at line 1, so they can be imported cleanly into Server Components (`how-it-works/page.tsx`, `terms/page.tsx`) as leaf UI wrappers without making the pages Client Components.
2. `frontend/src/app/page.tsx` is a Client Component; adding `<SiteFooter />` at the bottom of its outer flex container (`min-h-screen flex flex-col`) with `mt-auto` keeps the footer anchored at the bottom without changing any scan/auth logic.
3. No `date` or `new Date()` will be rendered on `/how-it-works` or `/terms` so Next.js 16 Cache Components prerenders both routes statically without dynamic bailout.

---

## File Structure

- Create: `frontend/src/app/components/SiteFooter.tsx` — Minimal shared footer (`How it works`, `Terms`, `Not medical advice.`).
- Create: `frontend/src/app/components/InfoPageShell.tsx` — Shared static shell for info pages: sticky/top bar with NutriScan wordmark (`/` link) and `"Back to scanner"` link, `max-w-[720px]` `<main>`, and `<SiteFooter />`.
- Create: `frontend/src/app/how-it-works/page.tsx` — Static Server Component explaining the 4-step pipeline, tier table, formula/caps/dietary rules, verified 10-ingredient worked example (`52` / `48`), limits, photo/data handling, and `"Scan a label"` CTA.
- Create: `frontend/src/app/terms/page.tsx` — Static Server Component with plain-language project terms, automated-opinion disclaimer, non-medical-advice warning, OCR limits, stored-data summary, photo policy, and bracketed placeholders.
- Modify: `frontend/src/app/page.tsx:263-286` — Add `<SiteFooter />` additively inside the outer page container.

---

## Review Focus

- **Cache Components prerender**: Any accidental `new Date()` or client-only hook in `InfoPageShell`, `SiteFooter`, `/how-it-works`, or `/terms` will fail `npm run build`.
- **Contrast & token purity**: Zero raw hex codes, zero non-token Tailwind colors (`red-*`, `amber-*`, `emerald-*`), zero `text-tangerine` on `bg-deep-teal`.
- **Mobile 375px layout**: Tier table, 2x2 step grid, header links, and footer links must wrap/scroll cleanly with zero horizontal overflow (`scrollWidth <= innerWidth`).
- **Color-blind accessibility**: Tier table and worked example must show dot shape (filled, hollow `border border-muted-teal`, dashed `border border-dashed border-muted-teal`) alongside text label.
- **Truthfulness**: Every statement on both pages matches the Step 0 Claims Table; unknown legal/contact metadata uses visible `[PLACEHOLDER]` tokens.

---

### Task 1: Shared `SiteFooter` and `InfoPageShell`

**Files:**
- Create: `frontend/src/app/components/SiteFooter.tsx`
- Create: `frontend/src/app/components/InfoPageShell.tsx`
- Modify: `frontend/src/app/page.tsx:263-286`

- [ ] **Step 1: Create `frontend/src/app/components/SiteFooter.tsx`**
  Render `<footer className="mt-auto border-t border-[rgba(11,59,60,0.08)] bg-cream">` with an inner `max-w-[1120px] mx-auto px-4 md:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-[13px] font-body text-muted-teal`:
  - Left/Nav links (`<nav aria-label="Footer navigation" className="flex items-center gap-2">`):
    - `<Link href="/how-it-works">` (`min-h-[44px] inline-flex items-center px-3 rounded-full text-deep-teal font-medium hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine`) -> `"How it works"`
    - `<Link href="/terms">` (same classes) -> `"Terms"`
  - Right notice: `<p className="text-muted-teal">Not medical advice.</p>`

- [ ] **Step 2: Create `frontend/src/app/components/InfoPageShell.tsx`**
  Export `InfoPageShell({ children }: { children: React.ReactNode })`:
  - Outer `<div className="min-h-screen flex flex-col bg-cream text-deep-teal font-body">`
  - `<header className="w-full border-b border-[rgba(11,59,60,0.08)] bg-cream">` with inner `max-w-[720px] mx-auto px-4 md:px-6 min-h-[64px] flex items-center justify-between gap-4`:
    - `<Link href="/">` containing the NutriScan SVG viewfinder mark (matching `Header.tsx`) + `NutriScan` wordmark (`font-display text-[20px] font-bold tracking-[-0.02em] text-deep-teal`, `min-h-[44px] inline-flex items-center gap-2 rounded-full px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine`)
    - `<Link href="/">` `"Back to scanner"` with left-arrow SVG (`min-h-[44px] px-4 rounded-full border border-[rgba(11,59,60,0.2)] bg-cream text-deep-teal font-label text-[14px] font-semibold inline-flex items-center gap-1.5 hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine`)
  - `<main className="flex-1 w-full max-w-[720px] mx-auto px-4 md:px-6 py-8 md:py-12 flex flex-col gap-8 motion-safe:animate-spring-in">`
  - `<SiteFooter />`

- [ ] **Step 3: Add `<SiteFooter />` to `frontend/src/app/page.tsx`**
  Import `SiteFooter` from `./components/SiteFooter` and render `<SiteFooter />` after `<AuthSheet hasPendingFile={hasPendingFile} />` inside the outer `div.min-h-screen.flex.flex-col`. Do not alter any state, hooks, or scan/auth logic.

---

### Task 2: `/how-it-works` Static Page

**Files:**
- Create: `frontend/src/app/how-it-works/page.tsx`

- [ ] **Step 1: Implement `frontend/src/app/how-it-works/page.tsx` with `Metadata` export**
  Export `metadata: Metadata = { title: 'How It Works — NutriScan', description: 'How NutriScan reads food labels, applies deterministic ingredient rules, and generates explanations.' }`.
  Sections inside `<InfoPageShell>`:
  1. **Header block**: Eyebrow `"How it works"` (`w-5 h-0.5 bg-tangerine` + `12px` uppercase `tracking-[0.14em]` `text-muted-teal`), `<h1>` (`font-display text-[32px] md:text-[40px] font-bold leading-[1.1] tracking-[-0.025em] text-deep-teal`), one-line subtitle (`max-w-[65ch] text-muted-teal`).
  2. **4-step flow** (`grid grid-cols-2 md:grid-cols-4 gap-3` of `bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-4 md:p-5`):
     - Step 1: Photograph the label (JPG or PNG, up to 10 MB; raw photo discarded before reading).
     - Step 2: Label text is read (Google Gemini extracts printed ingredient text and nested sub-ingredients; asks for a clearer photo if fewer than 2 items are found).
     - Step 3: Rules score 0 to 100 (deterministic rules sum tier penalties and dietary adjustments; AI never scores).
     - Step 4: Plain-English explanations (Gemini explains flagged items and overall summary; unseen non-trace items may be classified once for the shared database, never changing how rules score).
  3. **"The score" section** (`bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 md:p-8 flex flex-col gap-5`):
     - Accessible `<table>` with `<caption>` and `<th scope="col">` / `<th scope="row">`:
       - `Low` (filled `bg-leaf` dot) — penalty `2`
       - `Moderate` (filled `bg-honey-yellow` dot) — penalty `8`
       - `High` (filled `bg-tangerine` dot) — penalty `20`
       - `Unreviewed` (hollow `border border-muted-teal` dot) — penalty `0`
       - `Not in database` / Unknown (dashed `border border-dashed border-muted-teal` dot) — penalty `0`
     - Formula block (`100 - total penalties`, clamped to `0..100`).
     - Short paragraphs (`max-w-[65ch]`):
       - **Allergen cap:** Matching a selected FDA Major 9 allergen caps the score at `40` only when the score would otherwise exceed `40` (`min(40, base score)`).
       - **Diabetic rule:** Sugar-related `Low` items move to `Moderate` (8), and `Moderate` items move to `High` (20); `High`, `Unreviewed`, and `Not in database` stay unchanged.
       - **Vegan rule:** Each animal-derived ingredient adds `+15` to its own penalty and is flagged `Not vegan`.
       - **Incomplete analysis:** If `30%` or more of non-trace ingredients are `Unreviewed` or `Not in database`, the scan is marked incomplete.
  4. **Worked example** (`bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 md:p-8 flex flex-col gap-4`):
     - Lists the exact 10 ingredients (`Rolled oats Low 2`, `Cane sugar Low 2`, `Almonds Moderate 8`, `Honey Moderate 8`, `Soy lecithin Low 2`, `Dried milk Moderate 8`, `Wheat flour Low 2`, `Hydrogenated oil High 20`, `Natural flavor Unreviewed 0`, `Spice extract Unknown 0`) with dot indicators, showing `Total penalty: 52` and `Score: 48` (`100 - 52 = 48`).
  5. **"What it does not do"** (`bg-cream border border-[rgba(11,59,60,0.08)] rounded-card p-6 flex flex-col gap-3`):
     - Bullet list (`max-w-[65ch]`): scores the printed ingredient list rather than nutrition facts quantities; reads only what appears on the label; vision text recognition can misread blurry or curved text; you can edit, remove, add, and undo ingredients after a scan to recompute the score.
  6. **"Your photo"** (`bg-sand border border-[rgba(11,59,60,0.08)] rounded-card p-6 flex flex-col gap-3`):
     - Raw image bytes are held in memory only during upload, cleared immediately before OCR runs, and never stored in the database or on disk; signed-in scans store extracted text, parsed items, score, explanations, and dietary profile settings.
  7. **Final CTA**: `<Link href="/">` `"Scan a label"` styled as primary Tangerine pill button (`min-h-[48px] px-7 rounded-full bg-tangerine text-cream font-label font-semibold`).

---

### Task 3: `/terms` Static Page

**Files:**
- Create: `frontend/src/app/terms/page.tsx`

- [ ] **Step 1: Implement `frontend/src/app/terms/page.tsx` with `Metadata` export**
  Export `metadata: Metadata = { title: 'Terms — NutriScan', description: 'Plain-language project terms, disclaimers, and data handling for NutriScan.' }`.
  Sections inside `<InfoPageShell>`:
  1. **Header block**: Eyebrow `"Project terms"`, `<h1>` `"Terms & Disclaimers"`, subtitle naming `[PROJECT TITLE]` by `[INSTITUTION OR MAINTAINER NAME]` and `[EFFECTIVE OR LAST UPDATED DATE]`.
  2. **What NutriScan is**: Plain-language summary of what the app does (reads ingredient label photos and computes a rule-based score).
  3. **Automated opinion, not a verdict**: Scores are an automated output under NutriScan's published rules, not an official safety certification or regulatory verdict.
  4. **Not medical or allergy advice**: Persistent `Alert` (`variant="tangerine"`) + prose stating NutriScan does not provide medical, clinical, or allergy advice; always read the physical package before consuming.
  5. **Accuracy & text-recognition limits**: Automated text extraction (via Google Gemini) can misread packaging text; ingredients not yet in the database contribute `0` penalty and may trigger an incomplete-analysis notice at `>= 30%`.
  6. **Accounts & stored data**: Signed-in accounts store scan text, parsed ingredient items, scores, generated explanations, and dietary profile settings (FDA Major 9 allergy tags, Diabetic mode, Vegan mode). Deletion note with `[CONTACT EMAIL]` placeholder.
  7. **Photos**: Raw photo bytes are cleared from memory before OCR and are not stored by NutriScan; photos are sent to the Google Gemini API for text extraction during the scan.
  8. **Contact & governing terms**: Bracketed placeholders `[CONTACT EMAIL]` and `[JURISDICTION]`.

---

### Task 4: Verification (Build, Diff, Greps, Playwright Visual Check)

- [ ] **Step 1**: Run `cd frontend; npm run build` and verify exit code `0` with `/how-it-works` and `/terms` routes listed.
- [ ] **Step 2**: Run `git diff --stat 8577f62ace387c5064b5c52e8439d2acce7f3144..HEAD` (after commit) and verify changes are only under `frontend/` and `docs/superpowers/`.
- [ ] **Step 3**: Run greps over `frontend/src` for hex codes outside `@theme`, raw `fetch(`, and non-token color classes (`red-`, `emerald-`, `amber-`, `purple-`, `blue-`, `gray-`, `slate-`).
- [ ] **Step 4**: If Playwright + Chrome are installed (without installing anything), capture `/how-it-works` and `/terms` at `375x812` and `1440x900` into `docs/qa/info-pages/`, check console errors and horizontal overflow (`scrollWidth <= innerWidth`), and inspect the screenshots.
- [ ] **Step 5**: Commit once and present the Final Report with all pasted outputs.
