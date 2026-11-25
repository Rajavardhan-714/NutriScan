# Batch 4b Results States Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement Batch 4b of the NutriScan Results screen (allergen alerts, unreviewed/unknown `may_contain_allergens`, incomplete analysis, score floor `0`, diabetic bump caption, local empty-list state, reopened scan header, profile-changed banner, and sticky mobile score chip) from the approved Stitch designs.

**Architecture:** Extend the Batch 4a components (`ResultsView`, `ScorePanel`, `IngredientList`, `IngredientRow`, `useScanStream`, `page.tsx`, `dev-preview/page.tsx`) cleanly without modifying `AuthProvider`, `AuthSheet`, `apiFetch`, or any backend code. All new states are display-only except the local empty-list state, which guards against sending an empty `PATCH` (`HTTP 400 no_ingredients`) and restores locally on Undo.

**Tech Stack:** Next.js 16.4.6, React 19.3.0, TypeScript 5, Tailwind CSS v4.

**Spec:** Stitch HTML screens in `stitch_nutriscan_design_system/`:
- `results_default_mobile/code.html` (Screen 26 — sticky mobile chip)
- `results_allergen_alert/code.html` (Screen 27)
- `results_allergen_unreviewed_desktop/code.html` (Screen 28)
- `results_allergen_unreviewed_mobile/code.html` (Screen 29)
- `results_diabetic_profile/code.html` (Screen 30)
- `results_incomplete_analysis/code.html` (Screen 31)
- `results_score_floor_0_desktop/code.html` (Screen 32)
- `results_score_floor_0_mobile/code.html` (Screen 33)
- `results_empty_list_desktop/code.html` (Screen 34)
- `results_empty_list_mobile/code.html` (Screen 35)
- `results_reopened_rescore_desktop/code.html` (Screen 39)
- `results_reopened_rescore_mobile/code.html` (Screen 40)

---

## Step 0: Batch 4a Leftovers Verification
- **0a (Rule chip):** `IngredientRow.tsx:21-27,81-83,295-299` — renders `Rule: {tierLabel} = {basePenalty}` only when `item.penalty === TIER_BASE_PENALTY[effectiveTier]`; signed penalty still renders at `line 231`.
- **0b (Penalty breakdown Total):** `ScorePanel.tsx:63-65,288-332` — `Total` is `result.penalty_total` (omitted if undefined); per-tier subtotals render only when `sums.Low + sums.Moderate + sums.High === penalty_total`.
- **0c (`aria-live`):** `ScorePanel.tsx:25-37,74-76` — `prevScoreRef` suppresses announcement on initial render and announces only when `score` changes afterwards.

---

## Global Constraints

- Work only in `frontend/src/` and `docs/superpowers/`. Do NOT touch `backend/`, `.env*`, `package-lock.json`, Supabase config, auth code, or scoring logic.
- No new dependencies. Update `types.ts` additively only.
- Tokens only (`cream`, `sand`, `deep-teal`, `muted-teal`, `tangerine`, `leaf`, `honey-yellow`); no red, no hex outside `@theme` in `globals.css`, no non-token color classes, no emoji, flat style.
- Accessibility: 44px tap targets, visible 2px Tangerine focus rings, tier/status never conveyed by color alone, 4.5:1 contrast, keyboard operable, `prefers-reduced-motion` fallback.

---

## Screen-to-Component Mapping Table

| Screen # | Stitch Folder | Viewport | Component(s) | Controlling State / Prop |
| :--- | :--- | :--- | :--- | :--- |
| 26 (chip) | `results_default_mobile` | Mobile (`< lg`) | `ResultsView` / `MobileStickyScoreChip` | `IntersectionObserver` on `ScorePanel` gauge (`!isGaugeVisible && !isEmptyList`) |
| 27 | `results_allergen_alert` | Desktop & Mobile | `ScorePanel`, `IngredientRow` | `allergen_alerts.length > 0 && cap_applied === true` |
| 28, 29 | `results_allergen_unreviewed_desktop/mobile` | Desktop & Mobile | `ScorePanel`, `IngredientRow` | `allergen_alerts.length > 0 && cap_applied === false`; `item.may_contain_allergens === true` |
| 30 | `results_diabetic_profile` | Desktop & Mobile | `IngredientRow` | `item.flags.some(f => f.startsWith('Diabetic:')) \|\| (item.tier_applied && item.tier_applied !== item.tier)` |
| 31 | `results_incomplete_analysis` | Desktop & Mobile | `ScorePanel` | `incomplete_analysis === true` |
| 32, 33 | `results_score_floor_0_desktop/mobile` | Desktop & Mobile | `ScorePanel` | `typeof penalty_total === 'number' && penalty_total > 100 && score === 0` |
| 34, 35 | `results_empty_list_desktop/mobile` | Desktop & Mobile | `ResultsView`, `ScorePanel`, `IngredientList` | Local `isEmptyList === true` (after removing last item; `lastNonEmptyResultRef` held for Undo) |
| 39, 40 | `results_reopened_rescore_desktop/mobile` | Desktop & Mobile | `ResultsView` | `!isLiveScan && createdAt` (`Scanned {date, time}`); `profileChangedSinceScan` banner (Dismiss only) |

---

## Props & Variants Added

1. **`useScanStream.ts`**:
   - Add `createdAt: string | null` state populated from `data.created_at || null` inside `loadScanDetails` (`GET /api/scans/{id}/details` already returns `created_at` in ISO format — verified in `backend/app/api/scans.py:225`). Reset to `null` in `reset()`.
2. **`ScorePanel.tsx`**:
   - Props: `result: ScanResult | null`, `isEmptyList?: boolean`, `gaugeRef?: React.RefObject<HTMLDivElement | null>`, `onScanAnother: () => void`.
   - Variants:
     - `isEmptyList === true`: gauge renders `—`, `"0 to 100"`, no equation/coverage chips, no tier tallies/breakdown, `"Scan another"` button active.
     - Floor (`penalty_total > 100 && score === 0`): equation chip `"100 − {penalty_total} → 0"`, knob stroke `var(--color-tangerine)`.
     - Allergen alert (`allergen_alerts.length > 0`):
       - `cap_applied === true`: chip `"Capped at 40"`, `role="status"` Tangerine-bordered alert with capped wording.
       - `cap_applied === false`: normal equation chip (or floor chip if `score === 0 && penalty_total > 100`), `role="alert"` Tangerine-bordered alert with uncapped wording (never mentions cap).
     - `may_contain_allergens === true` summary card in ScorePanel (omitted when no item has `may_contain_allergens === true`).
     - `incomplete_analysis === true`: `role="status"` Deep-Teal-bordered alert.
3. **`IngredientRow.tsx`**:
   - Props: add `isAllergenMatch?: boolean`.
   - Variants:
     - `isAllergenMatch`: `border-l-4 border-l-tangerine` on row, `border-2 border-tangerine font-semibold` on `allergen_tag` badge.
     - `isDiabeticBumped` (`item.flags.some(f => f.startsWith('Diabetic:')) || (item.tier_applied && item.tier_applied !== item.tier)`): shows `"Raised one tier for your diabetic profile"` caption with Tangerine dot.
     - `item.may_contain_allergens === true`: renders Sand inset note `"{item.raw_name} is unreviewed and may contain allergens."` (or `unknown` if `effectiveTier === 'Not in database'`). `false` and `null` render nothing.
     - `canRemove`: always allowed when not `isMutating` (replaces 4a rule that disabled `Remove` at 1 item).
4. **`IngredientList.tsx`**:
   - Props: add `isEmptyList?: boolean`, `onScanAnother: () => void`.
   - Variant `isEmptyList === true`: hides `TierLegend` and rows, renders empty-state card (`"No ingredients left. Add one or scan again."` + `"Scan another"`), keeps `"Reset list"` (sends `PATCH` with `initialIngredients`) and `"Add unknown ingredient"` form (sends `PATCH` with `[trimmedName]`).
5. **`ResultsView.tsx`**:
   - Props: add `createdAt?: string | null`, `profileChangedSinceScan?: boolean` (default `false`).
   - Features:
     - Local `isEmptyList` state + `lastNonEmptyResultRef`: removing the last item sets `isEmptyList = true`, stores `result` in `lastNonEmptyResultRef`, shows `"Updated."` toast, and sends **no** `PATCH`. Clicking `"Undo"` while `isEmptyList` restores `lastNonEmptyResultRef.current` locally without calling `POST /undo`. Clicking `"Add unknown"` while `isEmptyList` sends `PATCH` with `[trimmedName]` and clears `isEmptyList` on success. Clicking `"Reset list"` sends `PATCH` with `initialIngredients` and clears `isEmptyList` on success.
     - Reopened scan header: when `!isLiveScan && createdAt`, formats `"Scanned {date, time}"` via `Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })`.
     - Profile-changed banner (`profileChangedSinceScan && !profileBannerDismissed`): Dismiss-only banner (see Copy Proposal below).
     - Sticky mobile score chip (`lg:hidden`, `aria-hidden="true"`, `IntersectionObserver` on `gaugeRef`, `motion-reduce:transition-none`, safe-area inset).

---

## Exact Copy Quoted from Stitch HTML & Proposed Wording

- **Capped allergen alert (Screen 27):**
  - Chip: `"Capped at 40"`
  - Banner: `"Allergen alert. An ingredient matches your allergy tags, so the score is capped at 40."`
- **Uncapped allergen alert (Screens 28, 29):**
  - Banner: `"Allergen alert. An ingredient matches your allergy tags."`
- **May contain allergens (`may_contain_allergens === true`, Screens 28, 29):**
  - Row & ScorePanel summary: `"{name} is unreviewed and may contain allergens."` (for `Not in database` items: `"{name} is unknown and may contain allergens."`; if multiple items in ScorePanel summary: `"{names} are unreviewed and may contain allergens."`)
- **Incomplete analysis (Screen 31):**
  - Banner: `"Incomplete analysis. 30% or more of this list is unreviewed or unknown, so a high score is not certified safety."`
- **Score floor (Screens 32, 33):**
  - Chip: `"100 − {penalty_total} → 0"`
- **Diabetic bump (Screen 30):**
  - Caption: `"Raised one tier for your diabetic profile"`
- **Empty list (Screens 34, 35):**
  - Card text: `"No ingredients left. Add one or scan again."`
  - CTA: `"Scan another"`
- **Reopened header (Screens 39, 40):**
  - Metadata: `"Scanned {Intl.DateTimeFormat output}"` (e.g. `"Scanned Nov 22, 2:14 PM"`)
- **Profile-changed banner (Screens 39, 40) — APPROVED WORDING:**
  - Stitch HTML (`results_reopened_rescore_desktop/code.html:68-74`) has `"Profile updated. Rescore this scan?"` with `"Rescore"` and `"Dismiss"` buttons.
  - Because no rescore endpoint exists, use: `"Your dietary profile changed after this scan. This score uses the profile from when you scanned."` plus `"Dismiss"` button only.

---

## Assumptions

1. **Empty-list local design:** Removing the last ingredient stores the previous `ScanResult` in `lastNonEmptyResultRef` and toggles `isEmptyList = true` locally in `ResultsView` without calling `PATCH`. `Undo` restores the ref locally (`isEmptyList = false`, no `POST /undo`); `Add unknown` sends `PATCH` with `[trimmedName]`; `Reset list` sends `PATCH` with `initialIngredients`. Navigating away (`Scan another`) resets all state.
2. **Allergen row highlight:** A row is treated as an allergen match (`isAllergenMatch`) when `item.flags.some(f => f.startsWith('Allergen conflict:'))` OR (`item.allergen_tag` matches an entry in `result.allergen_alerts` case-insensitively).
3. **`created_at` source:** `GET /api/scans/{scan_id}/details` already returns `created_at` (verified in `backend/app/api/scans.py:225`). `useScanStream.ts` will expose `createdAt` from `loadScanDetails`. If `createdAt` is null/invalid, the reopened date line is omitted cleanly.
4. **Sticky mobile chip positioning:** Rendered as a `sticky top-[72px] z-20 lg:hidden` bar at the top of `ResultsView` (directly beneath the `72px` sticky `Header` in `page.tsx`), with `aria-hidden="true"` and safe-area padding (`pt-[env(safe-area-inset-top)]` / `px-4`).

---

### Task 1: `useScanStream.ts` (`createdAt`) & `ScorePanel.tsx` (Allergen alerts, Incomplete analysis, Floor, Empty gauge, `may_contain_allergens` summary)
- [ ] Update `useScanStream.ts` to store and expose `createdAt: string | null` from `loadScanDetails` and reset it in `reset()`.
- [ ] Update `ScorePanel.tsx` to support `isEmptyList`, `gaugeRef`, `penalty_total > 100 && score === 0` floor chip + Tangerine knob, capped vs uncapped allergen alert banners, `may_contain_allergens` summary card, and `incomplete_analysis` banner.

### Task 2: `IngredientRow.tsx` & `IngredientList.tsx`
- [ ] Update `IngredientRow.tsx` to support `isAllergenMatch` (Tangerine left border + allergen chip), Diabetic bump caption (`"Raised one tier for your diabetic profile"`), `may_contain_allergens === true` Sand inset note (and nothing for `false`/`null`), and always-enabled `Remove` when not `isMutating`.
- [ ] Update `IngredientList.tsx` to render Stitch's empty-list card (`"No ingredients left. Add one or scan again."` + `"Scan another"`) when `isEmptyList === true`, keeping `"Reset list"` and `"Add unknown ingredient"`.

### Task 3: `ResultsView.tsx` & `page.tsx`
- [ ] Update `ResultsView.tsx` with local empty-list state (`lastNonEmptyResultRef` + local Undo), reopened `"Scanned {date, time}"` header, Dismiss-only `profileChangedSinceScan` banner, and `IntersectionObserver` `MobileStickyScoreChip` (`lg:hidden`, `aria-hidden="true"`).
- [ ] Pass `createdAt` from `useScanStream` into `ResultsView` in `page.tsx`.

### Task 4: Extend `dev-preview/page.tsx` & Verify
- [ ] Add static preview sections with `id` anchors for all Batch 4b states (`results_allergen_capped`, `results_allergen_uncapped`, `results_may_contain_true`, `results_incomplete`, `results_score_floor`, `results_diabetic`, `results_empty_list`, `results_reopened_header`, `results_profile_changed`, `results_sticky_mobile_chip`).
- [ ] Run `cd frontend; npm run build`, all 3 greps, and `curl` checks in dev (200) and prod (404), then commit once.
