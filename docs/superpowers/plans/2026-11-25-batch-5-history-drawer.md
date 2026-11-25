# Batch 5: History Drawer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `executing-plans` (Native) to implement this plan task-by-task after user approval.

**Goal:** Rebuild `HistoryDrawer` (and extract `HistoryRow` / date-grouping helpers) to match the approved Stitch Batch 5 designs (screens 41–51), using only `@theme` design tokens and existing `ui/` primitives, without modifying `backend/` or faking unsupported backend features.

**Architecture:**
- `HistoryDrawer` uses `DrawerSheet` (`variant="drawer"`, `title="History"`, subtitle `"{N} scan(s)"`, close `aria-label="Close history"`).
- `HistoryRow` renders each scan row with a non-nested layout: a primary `<button>` to open the scan (score ring + ingredient count + local time + `"Allergen alert"` chip when `allergen_alerts.length > 0` + chevron) and a separate `<button>` (`min-h-[44px] min-w-[44px]`) for delete, plus a touch/pointer swipe-left gesture on mobile that reveals the `w-[92px] bg-tangerine text-cream` `"Delete"` action.
- Deletion uses `ConfirmDialog` on desktop, optimistic removal from local state, a 7-second `Toast` (`"Scan deleted."` + `"Undo"`), and deferred `DELETE /api/scans/{scan_id}` flushed on toast expiry, drawer close, next delete, or unmount.
- `dev-preview/page.tsx` gains a Batch 5 History preview section rendering static drawer states (default, loading, empty, error, delete confirm, swipe delete, deleted-empty-with-undo) via an exported `HistoryDrawerContent` / state-driven preview props.

**Tech Stack:** Next.js 16.4.6 App Router, React 19.3.0, TypeScript 5, Tailwind v4 (`@theme` tokens only: `cream`, `sand`, `deep-teal`, `muted-teal`, `tangerine`, `leaf`, `honey-yellow`).

---

## Step 0: Batch 4a/4b Leftover Verification (All 4 Verified Present)

No code edits were needed for Step 0:

- **0a (Rule chip base-penalty check):**
  - `frontend/src/app/components/IngredientRow.tsx:21-27` defines `TIER_BASE_PENALTY: Record<string, number> = { Low: 2, Moderate: 8, High: 20, Unreviewed: 0, Unknown: 0 }`.
  - `frontend/src/app/components/IngredientRow.tsx:81-83` computes `const basePenalty = TIER_BASE_PENALTY[tierLabel]; const showRuleChip = item.penalty === basePenalty;`.
  - `frontend/src/app/components/IngredientRow.tsx:295-299` renders `Rule: {tierLabel} = {basePenalty}` only when `showRuleChip` is true.
- **0b (Penalty breakdown uses `result.penalty_total`):**
  - `frontend/src/app/components/ScorePanel.tsx:63-65` computes `showBreakdown = typeof penalty_total === 'number'` and `subtotalsMatchTotal = showBreakdown && sums.Low + sums.Moderate + sums.High === penalty_total`.
  - `frontend/src/app/components/ScorePanel.tsx:288-332` displays `penalty_total` for `"Total"` and only shows per-tier subtotals when `subtotalsMatchTotal` is true.
- **0c (`aria-live` does not announce on first render):**
  - `frontend/src/app/components/ScorePanel.tsx:25-37` initializes `prevScoreRef` on mount and calls `setLiveAnnouncement` only when `prevScoreRef.current !== result.score` on subsequent updates.
  - `frontend/src/app/components/ScorePanel.tsx:74-76` renders `<div className="sr-only" aria-live="polite" aria-atomic="true">{liveAnnouncement}</div>`.
- **0d (`Header` height sync via `ResizeObserver`):**
  - `frontend/src/app/components/Header.tsx:32-36` observes the header element with `new ResizeObserver(updateHeight)` and disconnects on cleanup.

---

## Backend Inspection (`backend/app/api/scans.py`)

1. **Exact fields in each `GET /api/scans` item (`list_history`, lines 183–214):**
   - `scan_id`: `str`
   - `created_at`: `str` (ISO timestamp)
   - `status`: `str` (`"completed"`)
   - `score`: `int | None`
   - `ingredient_count`: `int`
   - `allergen_alerts`: `list[str]`
   - *Absent:* No ingredient names (`items`) and no `incomplete_analysis` boolean.
2. **Pagination support:**
   - **None.** `list_history` accepts only `user: AuthenticatedUser = Depends(get_current_user)` with no `limit`, `offset`, or `cursor` query parameters.
   - Therefore screens **46** and **47** (`Load more` loading) are **`blocked: backend`** and MUST NOT be implemented or faked.
3. **`DELETE /api/scans/{scan_id}` (`delete_scan`, lines 233–241):**
   - Returns JSON: `{"deleted": True, "scan_id": scan_id}`.

---

## Screen-to-Component Mapping (Stitch Screens 41–51)

| # | Stitch Folder | Status | Target Component(s) | Notes & Copy |
|---|---|---|---|---|
| 41 | `history_default_desktop` | Planned | `HistoryDrawer`, `HistoryRow`, `DrawerSheet` | Header `"History"`, `"{N} scans"` (`"1 scan"` / `"0 scans"`), groups `"Today"`, `"Yesterday"`, `"Earlier this week"`, `"Older"`. Row displays `"{N} ingredients"` (since backend omits ingredient names), local time, `"Allergen alert"` chip if `allergen_alerts.length > 0`, delete button. Omit `"Incomplete"` chip (backend gap). |
| 42 | `history_default_mobile` | Planned | `HistoryDrawer`, `HistoryRow`, `DrawerSheet` | Mobile bottom sheet (`rounded-t-[28px]`, grabber handled by `DrawerSheet`), same row content. |
| 43 | `history_loading` | Planned | `HistoryDrawer`, `Skeleton` | `aria-busy="true"`, Sand-on-Cream pulsing skeleton rows (`min-h-[72px] rounded-[18px]`). |
| 44 | `history_empty` | Planned | `HistoryDrawer`, `Button` | Header `"0 scans"`, line illustration (Deep Teal stroke + Cream fill), `"No scans yet. Your first scan will appear here."`, Tangerine button `"Scan a label"`. |
| 45 | `history_error` | Planned | `HistoryDrawer`, `Alert`/`Panel`, `Button` | `role="alert"`, Cream card with `border-l-4 border-l-tangerine`, `"Couldn't load your history."`, button `"Try again"`. |
| 46 | `history_load_more_loading_desktop` | **blocked: backend** | — | `GET /api/scans` has no pagination (`limit`/`offset`/`cursor`). |
| 47 | `history_load_more_loading_mobile` | **blocked: backend** | — | `GET /api/scans` has no pagination (`limit`/`offset`/`cursor`). |
| 48 | `history_delete_confirm_desktop` | Planned | `HistoryDrawer`, `ConfirmDialog` | Desktop delete button opens `ConfirmDialog` with title `"Delete this scan?"`, confirm `"Delete"` (Tangerine, `isDestructive`), cancel `"Cancel"`. |
| 49 | `history_delete_swipe_mobile` | Planned | `HistoryRow` | Touch/pointer swipe-left reveals `w-[92px] bg-tangerine text-cream` `"Delete"` button; visible 44px delete button remains on every row for keyboard/non-gesture users. |
| 50 | `history_deleted_empty_undo_desktop` | Planned | `HistoryDrawer`, `Toast` | Deleting last scan shows empty state (`"0 scans"`, `"No scans yet. Your first scan will appear here."`, `"Scan a label"`) + Deep Teal `Toast` `"Scan deleted."` with `"Undo"` button. |
| 51 | `history_deleted_empty_undo_mobile` | Planned | `HistoryDrawer`, `Toast` | Same empty state + bottom Deep Teal `Toast` `"Scan deleted."` with `"Undo"` button. |

---

## Global Constraints & Assumptions

1. **Score Ring Thresholds:** Matching Stitch HTML (`72, 85 -> border-leaf`; `48, 56, 64 -> border-honey-yellow`; `31 -> border-tangerine`):
   - `score >= 70` -> `border-leaf`
   - `40 <= score <= 69` -> `border-honey-yellow`
   - `score < 40` -> `border-tangerine`
   - `score === null` -> `border-deep-teal/20` (displays `"--"`)
2. **Row Title Copy (Backend Data Gap):** Stitch mocks `"Rolled oats, Cane sugar +8"`, which requires ingredient names not returned by `GET /api/scans`. We display `"{N} ingredients"` (or `"1 ingredient"` when `ingredient_count === 1`), plus local formatted time (e.g., `2:14 PM`).
3. **Incomplete Chip Omitted:** `GET /api/scans` does not return `incomplete_analysis`, so the `"Incomplete"` chip in Stitch screen 41 is omitted rather than guessed.
4. **Local Calendar Date Grouping:** Group headers (`"Today"`, `"Yesterday"`, `"Earlier this week"`, `"Older"`) compare the local calendar date (`year`, `month`, `date` from `new Date(created_at)`) against the user's local `today`, `yesterday`, and `6 days ago` start-of-day. A scan at `23:50` local yesterday and `00:10` local today always land in `"Yesterday"` and `"Today"` respectively regardless of UTC offset.
5. **Active Scan Deletion:** `HistoryDrawer` accepts `activeScanId?: string | null` and `onActiveScanDeleted?: () => void`. If the user deletes the currently displayed scan (`activeScanId === scan_id`) and does not click `"Undo"` before the deferred `DELETE` commits, `onActiveScanDeleted?.()` is called (wired in `page.tsx` to `handleCancel`) to reset the main view to the idle home screen instead of leaving a deleted scan open.
6. **Deferred Delete & Undo Lifecycle:**
   - Confirming delete (or tapping the revealed mobile swipe `"Delete"` button) immediately removes the item from the displayed `items` list, stores `{ item, index, timerId }` in `pendingDeleteRef`, and opens the `Toast` (`"Scan deleted."`, `actionText="Undo"`, `durationMs={7000}`).
   - If the user deletes a *second* item while a previous delete is still pending, the first pending delete is flushed immediately via `DELETE /api/scans/{scan_id}` before queuing the new one.
   - If the user clicks `"Undo"`, the timer is cleared, `pendingDeleteRef` is cleared, and the item is restored at its original index with zero network request.
   - When the `Toast` closes/expires, or the drawer closes, or `HistoryDrawer` unmounts, any remaining `pendingDeleteRef` is flushed immediately via `DELETE /api/scans/{scan_id}`.
   - If `DELETE` fails, the item is restored to the list (if the drawer is still mounted) and an error message (`"Couldn't delete scan. Please try again."`) is shown.
7. **Tokens & No Forbidden Patterns:** Only `@theme` tokens (`cream`, `sand`, `deep-teal`, `muted-teal`, `tangerine`, `leaf`, `honey-yellow`), `rgba(11,59,60,...)` borders/shadows matching existing components, zero hex literals in JSX/TSX, zero `red-*` / `green-*` / `yellow-*` / `amber-*` / `black` / `neutral-*`, zero emoji.

---

## Component Interfaces

### `frontend/src/app/components/HistoryRow.tsx`
```ts
export interface HistoryScanItem {
  scan_id: string;
  created_at: string;
  status: string;
  score: number | null;
  ingredient_count: number;
  allergen_alerts: string[];
}

export interface HistoryRowProps {
  item: HistoryScanItem;
  onSelect: (scanId: string) => void;
  onRequestDelete: (item: HistoryScanItem) => void;
  onSwipeDelete: (item: HistoryScanItem) => void;
  isDeleting?: boolean;
  /** Preview-only prop to force the mobile swipe-revealed state in dev-preview */
  forceSwipedOpen?: boolean;
}
```
- Uses two sibling `<button>` elements inside a relative overflow-hidden row container (`min-h-[72px] rounded-[18px]`):
  1. Primary `<button type="button">` (`flex-1 flex items-center gap-3 text-left min-h-[44px]`) to open the scan.
  2. Delete icon `<button type="button">` (`min-h-[44px] min-w-[44px]`) with `aria-label="Delete scan from {time}"` that calls `onRequestDelete(item)`.
  3. On touch/pointer horizontal swipe left (`dx < -48px`), reveals a `w-[92px] bg-tangerine text-cream` `"Delete"` button (`min-h-[44px]`) that triggers `onSwipeDelete(item)` directly (matching screen 49).

### `frontend/src/app/components/HistoryDrawer.tsx`
```ts
export interface HistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectScan: (scanId: string) => void;
  activeScanId?: string | null;
  onActiveScanDeleted?: () => void;
}
```
- Also exports `groupHistoryScans(items: HistoryScanItem[], now?: Date)` for deterministic date-grouping tests/preview and `HistoryDrawerContent` for static state rendering in `dev-preview/page.tsx`.

---

## Tasks

### Task 1: Create `HistoryRow.tsx` + Date Grouping Helper
- **Files:** Create `frontend/src/app/components/HistoryRow.tsx`
- Implement `getScoreRingClass(score: number | null)` (`>= 70` `border-leaf`, `40..69` `border-honey-yellow`, `< 40` `border-tangerine`, `null` `border-deep-teal/20`).
- Implement non-nested row layout (primary open `<button>` + sibling 44x44 delete `<button>` + mobile swipe-left reveal `"Delete"` button).
- Implement `"Allergen alert"` Chip (`variant="tangerine"` or exact Stitch `bg-tangerine/15 text-tangerine` token styling) when `item.allergen_alerts.length > 0`.

### Task 2: Rebuild `HistoryDrawer.tsx`
- **Files:** Modify `frontend/src/app/components/HistoryDrawer.tsx`
- Export `groupHistoryScans(items, now)` implementing local calendar-day grouping (`"Today"`, `"Yesterday"`, `"Earlier this week"`, `"Older"`).
- Export `HistoryDrawerContent` (pure presentational body for loading, error, empty, grouped list, inline/toast states) so `dev-preview/page.tsx` can render every Stitch state cleanly.
- Implement `HistoryDrawer` using `DrawerSheet` (`variant="drawer"`, `title="History"`, subtitle `"{N} scan(s)"`), `ConfirmDialog` (`"Delete this scan?"`), and `Toast` (`"Scan deleted."` + `"Undo"`).
- Implement deferred `DELETE /api/scans/{scan_id}` with `pendingDeleteRef`, flush on toast close / drawer close / next delete / unmount, and `onActiveScanDeleted` callback when `activeScanId` is permanently deleted.

### Task 3: Wire `page.tsx` and Extend `dev-preview/page.tsx`
- **Files:** Modify `frontend/src/app/page.tsx`, `frontend/src/app/dev-preview/page.tsx`
- In `page.tsx`, pass `activeScanId={scanId}` and `onActiveScanDeleted={handleCancel}` to `<HistoryDrawer />`.
- In `dev-preview/page.tsx`, add a `"Batch 5 — History Drawer"` section showcasing: Default Desktop/Mobile list (with `Today`/`Yesterday`/`Earlier this week` + `"Allergen alert"`), Loading skeleton, Empty state, Error state, Swipe-to-delete state, and Deleted-empty-with-Undo Toast state.

### Task 4: Verification & Commit (`verification-before-completion`)
- Run `cd frontend; npm run build` and verify 0 errors.
- Run grep checks across `frontend/src/app/components/HistoryDrawer.tsx`, `HistoryRow.tsx`, `page.tsx`, `dev-preview/page.tsx` for hex literals, `red-`/`green-`/`yellow-`/`amber-`/`black`/`neutral-`, and emoji.
- Run `curl` against `http://localhost:3000/dev-preview` (if dev server started) or build output check, paste real outputs in Final Report.
- Commit once with `& "C:\Program Files\Git\bin\git.exe" commit -m "feat(frontend): rebuild HistoryDrawer for Batch 5 Stitch designs"`.
