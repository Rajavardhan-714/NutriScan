# Batch 4a Results UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Batch 4a of the NutriScan Results screen (loading skeleton, default desktop/mobile results, expanded/editing/rechecking/unknown ingredient rows, and edit-and-undo toast) from the approved Stitch designs, and wire `ResultsView` into `page.tsx` and `dev-preview/page.tsx`.

**Architecture:** Decompose the Results UI into focused, reusable components under `frontend/src/app/components/` (`ResultsView`, `ScorePanel`, `TierLegend`, `IngredientList`, `IngredientRow`), reusing existing primitives in `frontend/src/app/components/ui/` (`Toast`, `Skeleton`, etc.) and existing `useScanStream` (`patchIngredients`, `undoPatch`). All colors use `@theme` tokens in `globals.css` with zero hex values outside `@theme`, zero red, zero shadows/gradients, and full keyboard/screen-reader accessibility.

**Tech Stack:** Next.js 16.4.6 App Router, React 19.3.0, TypeScript 5, Tailwind CSS v4.

**Spec:** Stitch HTML screens in `stitch_nutriscan_design_system/`:
- `results_loading_skeleton/code.html` (Screen 24)
- `results_default_desktop/code.html` (Screen 25)
- `results_default_mobile/code.html` (Screen 26)
- `results_edit_toast/code.html` (Screen 36)
- `results_row_recheck_unknown_desktop/code.html` (Screen 37)
- `results_row_recheck_unknown_mobile/code.html` (Screen 38)

---

## Global Constraints

- Work only in `frontend/src/`. Read-only access to `backend/` (already inspected `backend/app/domain/scoring.py`).
- Do NOT touch: `backend/`, `.env*`, `package-lock.json`, Supabase config, auth code (`AuthProvider`, `AuthSheet`, `apiFetch`), or scoring logic.
- Do NOT start Batch 4b (allergen banners, empty list error state, score floor/cap equation variants, incomplete analysis banner, reopened header, sticky mobile chip, `may_contain_allergens` UI) or Batches 5 and 6.
- No hex values outside `@theme`, no new color tokens, no non-token color utilities (`bg-black`, `bg-white`, `text-black`, `text-white`, `gray-*`, `red-*`, etc.), no emoji, no shadows or gradients.
- Accessibility: 44px minimum tap targets, visible 2px Tangerine focus rings (`focus-visible:ring-2 focus-visible:ring-tangerine`), tier meaning never conveyed by color alone (dot shape + text label), keyboard-operable row expand/edit/undo, `prefers-reduced-motion` support.
- Use Stitch's exact copy verbatim; do not invent copy.
- Never delete old unused component files (`ResultCard.tsx`, `ProgressivePipeline.tsx`); list them in the final report.

---

## Screen-to-Component Mapping Table

| Screen # | Stitch Folder | Viewport | Component(s) | Controlling State / Prop |
| :--- | :--- | :--- | :--- | :--- |
| 24 | `results_loading_skeleton` | Desktop & Mobile | `ResultsView` | `isLoading={true}` |
| 25 | `results_default_desktop` | Desktop (`lg:`, 1440px) | `ResultsView`, `ScorePanel`, `TierLegend`, `IngredientList`, `IngredientRow` | `result` present, `isLoading={false}` |
| 26 | `results_default_mobile` | Mobile (375px) | `ResultsView`, `ScorePanel`, `TierLegend`, `IngredientList`, `IngredientRow` | `result` present, single-column stack (score first) |
| 36 | `results_edit_toast` | Desktop & Mobile | `IngredientRow`, `Toast` | `isEditing={true}`, `toastMessage="Updated."` + `onAction={onUndo}` |
| 37 | `results_row_recheck_unknown_desktop` | Desktop | `IngredientRow` | `isRechecking={true}`, `tier === 'Not in database'` |
| 38 | `results_row_recheck_unknown_mobile` | Mobile | `IngredientRow` | `isRechecking={true}`, `tier === 'Not in database'` |

---

## Component List (Props & Variants)

1. **`ResultsView`** (`frontend/src/app/components/ResultsView.tsx`)
   - Props: `result: ScanResult | null`, `explanations: Record<string, string>`, `isLoading?: boolean`, `onPatchIngredients: (ingredients: string[]) => Promise<void>`, `onUndo: () => Promise<void>`, `onResetScan: () => void`, `initialIngredients?: string[]`
   - Variants: `isLoading === true` (renders Screen 24 skeleton layout); `result !== null` (renders two-column desktop `lg:flex-row` with 390px sticky `ScorePanel` left + `IngredientList` right, or single-column mobile with `ScorePanel` first).
2. **`ScorePanel`** (`frontend/src/app/components/ScorePanel.tsx`)
   - Props: `result: ScanResult`, `onScanAnother: () => void`
   - Features: Semicircle SVG gauge using CSS `var(--color-*)` tokens (no raw hex literals in JSX) with ticks at `0, 25, 50, 75, 100`, `role="img"` with `aria-label="Safety score {score} out of 100"`, `aria-live="polite"` region announcing score changes, large tabular numerals, `"0 to 100"` caption, Equation chip (`"100 − {penalty_total} = {score}"` shown ONLY when `typeof result.penalty_total === 'number' && 100 - result.penalty_total === result.score`), Coverage chip (`"Unreviewed or unknown: {pct}%."` mirroring `scoring.py` rule), 3-pill Tier Tally row (`Low`, `Moderate`, `High`), collapsed `"Penalty breakdown"` `<details>`, and full-width `"Scan another"` Tangerine pill.
3. **`TierLegend`** (`frontend/src/app/components/TierLegend.tsx`)
   - Props: `compact?: boolean`
   - Features: Lists all 5 tiers with exact dot styles and penalties: `Low, 2` (filled `bg-leaf`), `Moderate, 8` (filled `bg-honey-yellow`), `High, 20` (filled `bg-tangerine`), `Unreviewed, 0` (hollow `border-[1.6px] border-deep-teal`), `Unknown, 0` (dashed `border-[1.6px] border-dashed border-deep-teal`).
4. **`IngredientList`** (`frontend/src/app/components/IngredientList.tsx`)
   - Props: `items: ParsedItem[]`, `explanations: Record<string, string>`, `recheckingIndex: number | null`, `onEditItem: (index: number, newName: string) => Promise<void>`, `onRemoveItem: (index: number) => Promise<void>`, `onAddUnknown: (name: string) => Promise<void>`, `onResetList?: () => void`, `canResetList?: boolean`
   - Features: Header (`"Ingredient list"` + `"Reset list"`), subtitle, `TierLegend`, stable-sorted rows by `penalty` descending, `"Add unknown ingredient"` form (`"Ingredient name"` input + `"Add unknown"` button), and footer (`"The AI explains. It never scores."` / `"Not medical advice."`).
5. **`IngredientRow`** (`frontend/src/app/components/IngredientRow.tsx`)
   - Props: `item: ParsedItem`, `explanation?: string`, `isExpanded: boolean`, `isEditing: boolean`, `isRechecking: boolean`, `canRemove: boolean`, `onToggleExpand: () => void`, `onStartEdit: () => void`, `onCancelEdit: () => void`, `onSaveEdit: (newName: string) => void`, `onRemove: () => void`
   - Variants: `collapsed`, `expanded`, `editing`, `rechecking`, `unknown`/`unreviewed`.

---

## Exact Copy Quoted from Stitch HTML

- Back link & CTA: `"Scan another"`
- Metadata line: `"Label scan · just now"`
- Score panel eyebrow: `"Safety Score"`, caption: `"0 to 100"`
- Equation chip: `"100 − {penalty_total} = {score}"`
- Coverage chip: `"Unreviewed or unknown: {pct}%."`
- Penalty breakdown disclosure: `"Penalty breakdown"`, `"Total"`
- Ingredient list header: `"Ingredient list"`, `"Reset list"`
- Ingredient list subtitle: `"Removing or adding items recomputes the score. No re-scan."`
- Legend items: `"Low, 2"`, `"Moderate, 8"`, `"High, 20"`, `"Unreviewed, 0"`, `"Unknown, 0"`
- Expanded row: `"Why it was flagged"`, `"Written by the AI. It does not change the score."`, `"Edit name"`, `"Remove"`, `"Rule: {tierLabel} = {tierPenalty}"`
- Editing row: `"Edit ingredient name"` (`sr-only`), `"Save"`, `"Cancel"`
- Rechecking row: `"Rechecking ingredient…"`
- Unknown/Unreviewed row descriptions:
  - Unreviewed: `"Not yet reviewed. Adds nothing to the score."`
  - Unknown: `"Not in the database. Adds nothing to the score."`
- Add unknown form: `"Add unknown ingredient"`, placeholder `"Ingredient name"`, button `"Add unknown"`
- Footer: `"The AI explains. It never scores."`, `"Not medical advice."`
- Toast: `"Updated."`, action `"Undo"`

---

## Approved Plan Adjustments

1. **Rule chip:** Show `"Rule: {tier_applied ?? tier} = {N}"` only when `item.penalty` equals that tier's base penalty (`Low 2, Moderate 8, High 20, Unreviewed 0, Unknown 0`). Otherwise hide the chip, still show signed `item.penalty`, and render `item.flags` as plain muted text under the explanation.
2. **Penalty breakdown:** `"Total"` MUST be `result.penalty_total`; omit breakdown if `penalty_total === undefined`. Show per-tier subtotals (sum of `item.penalty` grouped by `tier_applied ?? tier`) only if they sum to `penalty_total`; otherwise show Total alone.
3. **Metadata line:** Show `"Label scan · just now"` only for live scans in this session; omit for `loadScanDetails`.
4. **In-flight guard:** Disable `Edit name`, `Remove`, `Add unknown`, `Reset list`, and `Undo` while any PATCH/undo request is pending; show `"Updated."` toast only on success.
5. **`aria-live`:** Announce score changes only after initial render (when score changes afterwards).
6. **Toast default:** Zero other `Toast` callers exist in `frontend/src/`, so make the flat Deep Teal variant (`bg-deep-teal text-cream rounded-full`, no `shadow-lg`) the default.

---

## Assumptions

1. **SVG Gauge & Token Compliance:** Stitch's SVG uses `#0B3B3C`, `#F2B134`, `#FFF8EC`, `#1E4A48` directly in SVG attributes. To satisfy the strict grep check for hex codes outside `@theme` in `frontend/src/`, all SVG `stroke`/`fill` attributes in `ScorePanel` will reference CSS custom properties defined in `globals.css` `@theme` (`var(--color-deep-teal)`, `var(--color-honey-yellow)`, `var(--color-cream)`, `var(--color-muted-teal)`).
2. **`Toast.tsx` Flat Deep-Teal Variant & Timer Reset:** `Toast.tsx` currently has `bg-sand`, `shadow-lg`, and does not reset `remainingTimeRef` when `message` re-appears. We will add `variant?: 'sand' | 'deep-teal'` (default `'sand'` to avoid breaking any other caller) where `'deep-teal'` renders Stitch's flat pill (`rounded-full bg-deep-teal text-cream border border-cream/15`, no `shadow-*`), and reset `remainingTimeRef.current = durationMs` whenever `message` changes.
3. **`useScanStream` Patch/Undo Return Boolean:** `patchIngredients` and `undoPatch` currently swallow non-OK responses without returning success status. Updating them to return `Promise<boolean>` (returning `true` on `res.ok`, `false` otherwise) allows `ResultsView` to show `"Updated."` toast **only** when `PATCH` succeeds, without changing any request payload or error handling.
4. **Empty List Guard on Remove / Edit:** If `items.length <= 1` and the user clicks `Remove` (or submits a blank name), `ResultsView` will **not** call `patchIngredients` (preventing HTTP 400 `no_ingredients`). This behavior will be listed as a Batch 4b TODO where the empty-list error state is implemented.
5. **Coverage Chip Calculation:** Verified in `backend/app/domain/scoring.py` lines 35–36 & 80–83: `unknown_count` counts items where `tier in ('Not in database', 'Unreviewed')` and `'Precautionary / Traces'` is not in `flags`, and divides by `items.length`. Since `tier` and `flags` are both present on `ParsedItem`, `ScorePanel` mirrors this exact rule (guarded against `items.length === 0`).
6. **`Reset list` Action:** `page.tsx` tracks `initialIngredientsRef` when a scan's initial `ScanResult` arrives (or `parsedItems` raw names), and passes `initialIngredients` to `ResultsView`. Clicking `"Reset list"` calls `onPatchIngredients(initialIngredients)` (disabled if `initialIngredients` is empty or unchanged).

---

## Review Focus

- **Empty list via Remove or Edit:** Removing the last remaining ingredient must not send `PATCH /api/scans/{id}/ingredients`.
- **Equation chip edge cases:** When `penalty_total` is undefined, or `100 - penalty_total !== score` (floored or capped scan), the equation chip must be hidden in 4a.
- **Toast timer re-trigger:** Performing two edits in a row must reset the 7-second auto-dismiss timer cleanly and pause on hover/focus.
- **`may_contain_allergens` is `null` or `true`:** Batch 4a must ignore `may_contain_allergens` (never render a badge or treat `null` as `false`).
- **Keyboard navigation:** Expanding/collapsing rows, opening inline edit, pressing Enter/Escape, and triggering Undo must work via keyboard with visible 2px Tangerine focus rings.

---

### Task 1: Update `types.ts`, `Toast.tsx`, and `useScanStream.ts`

**Files:**
- Modify: `frontend/src/app/types.ts`
- Modify: `frontend/src/app/components/ui/Toast.tsx`
- Modify: `frontend/src/app/useScanStream.ts:193-225`

- [ ] **Step 1:** Add `'Unreviewed'` to `SeverityTier` and add optional fields `may_contain_allergens?: boolean | null` to `ParsedItem` and `penalty_total?: number`, `cap_applied?: boolean` to `ScanResult` in `frontend/src/app/types.ts`.
- [ ] **Step 2:** In `frontend/src/app/components/ui/Toast.tsx`, add `variant?: 'sand' | 'deep-teal'` (supporting Stitch's flat `bg-deep-teal text-cream rounded-full` toast with no `shadow-*` and 44px `Undo` button) and reset `remainingTimeRef.current = durationMs` whenever `message` changes.
- [ ] **Step 3:** In `frontend/src/app/useScanStream.ts`, have `patchIngredients` and `undoPatch` return `Promise<boolean>` (`true` when `res.ok`, `false` otherwise) without altering payloads or `apiFetch` calls.

---

### Task 2: Build `TierLegend` and `ScorePanel`

**Files:**
- Create: `frontend/src/app/components/TierLegend.tsx`
- Create: `frontend/src/app/components/ScorePanel.tsx`

- [ ] **Step 1:** Create `TierLegend.tsx` rendering the 5-item legend (`Low, 2`, `Moderate, 8`, `High, 20`, `Unreviewed, 0`, `Unknown, 0`) with exact dot styles and `compact` prop for mobile/desktop spacing.
- [ ] **Step 2:** Create `ScorePanel.tsx` with:
  - Semicircle SVG gauge using `var(--color-*)` tokens, ticks (`0, 25, 50, 75, 100`), `role="img"`, `aria-label="Safety score {score} out of 100"`, and `aria-live="polite"` announcement.
  - Conditional Equation chip (`100 − {penalty_total} = {score}` only when `typeof penalty_total === 'number' && 100 - penalty_total === score`).
  - Coverage chip (`Unreviewed or unknown: {pct}%.`) mirroring `scoring.py`.
  - 3-pill Tier Tally row (`Low`, `Moderate`, `High` counts using `tier_applied ?? tier`).
  - Collapsed `"Penalty breakdown"` `<details>` and `"Scan another"` Tangerine pill.

---

### Task 3: Build `IngredientRow` and `IngredientList`

**Files:**
- Create: `frontend/src/app/components/IngredientRow.tsx`
- Create: `frontend/src/app/components/IngredientList.tsx`

- [ ] **Step 1:** Create `IngredientRow.tsx` supporting collapsed, expanded (`Why it was flagged`, AI explanation, `"Written by the AI. It does not change the score."`, `"Edit name"`, `"Remove"`, `"Rule: {tier} = {penalty}"`), inline editing (`Save`/`Cancel`, 44px targets), rechecking (`"Rechecking ingredient…"` + `—`), and Unknown/Unreviewed descriptions. Ignore `may_contain_allergens`.
- [ ] **Step 2:** Create `IngredientList.tsx` with header (`"Ingredient list"` + `"Reset list"`), subtitle, `TierLegend`, stable sort by `penalty` descending, `"Add unknown ingredient"` form, and footer copy. Guard against zero-ingredient `PATCH` on Remove/Edit.

---

### Task 4: Build `ResultsView` and Wire into `page.tsx`

**Files:**
- Create: `frontend/src/app/components/ResultsView.tsx`
- Modify: `frontend/src/app/page.tsx`

- [ ] **Step 1:** Create `ResultsView.tsx` orchestrating `isLoading` skeleton (Screen 24), desktop 2-column / mobile single-column layout, row expand/edit/recheck state, `Toast` (`"Updated."` + `"Undo"`, 7s, pauses on hover/focus), and `onPatchIngredients` / `onUndo`.
- [ ] **Step 2:** Wire `ResultsView` into `frontend/src/app/page.tsx` in place of `ResultCard` (keep `ResultCard.tsx` and `ProgressivePipeline.tsx` on disk untouched), tracking `initialIngredients` for `"Reset list"`.

---

### Task 5: Extend `dev-preview/page.tsx` with Static Batch 4a States & Verify

**Files:**
- Modify: `frontend/src/app/dev-preview/page.tsx`

- [ ] **Step 1:** Add 7 static Results preview sections with `id` anchors (`results_skeleton`, `results_default_desktop`, `results_default_mobile`, `results_row_expanded`, `results_row_editing`, `results_edit_toast`, `results_row_recheck_unknown`) using the exact Stitch sample data (10 items, score 48, penalty_total 52).
- [ ] **Step 2:** Run `cd frontend; npm run build`, grep checks (hex, raw `fetch(`, non-token colors), dev/prod `curl` checks on `/dev-preview`, and commit once.
