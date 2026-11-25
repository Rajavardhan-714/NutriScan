# Batch 6: Profile Drawer & Profile-Changed Banner Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `executing-plans` (Native) to execute this plan task-by-task after user approval.

**Starting Commit Hash:** `ba90713f490a0afeb739bf2e0fed9272d443f88e`

**Goal:** Rebuild `ProfileDrawer` to match the approved Stitch Batch 6 designs (screens 52–62) using only `@theme` tokens and `ui/` primitives, and wire `profileChangedSinceScan` in `page.tsx` so saving a profile that differs from the scan-time profile snapshot displays the Results profile-changed banner.

**Architecture:**
- `ProfileDrawer` uses `DrawerSheet` (`variant="drawer"`, `title="Profile"`, truncated user email from `useAuth`), `Switch` (Diabetic & Vegan), `Chip` (`variant="allergy"` with check icon when selected), `Alert` (save error / load failed), `Skeleton` (loading switches & chips), `Button` (Save with inline spinner when saving, Sign Out in footer), `ConfirmDialog` (`"Discard changes?"`), and `Toast` (`"Profile saved"`).
- Export `ProfileDrawerContent` so `dev-preview/page.tsx` can render every static state (52–62) without API calls.
- In `page.tsx`, maintain `savedProfileSnapshot` (updated on `ProfileDrawer` load/save and cleared on `auth:signed-out`) and `scanTimeProfileRef` (captured when scan starts or when result first arrives) to compute `profileChangedSinceScan` conservatively without rescoring.

**Tech Stack:** Next.js 16.4.6 App Router, React 19.3.0, TypeScript 5, Tailwind v4 (`@theme` tokens only).

---

## Step 0: Leftover Verification (All Verified Present)

- **0a (Toast pause-on-hover timer after `Date.now()` prerender fix):**
  - `frontend/src/app/components/ui/Toast.tsx:26`: `const lastStartRef = useRef<number>(0);`
  - `frontend/src/app/components/ui/Toast.tsx:37`: `lastStartRef.current = Date.now();` (records start time when `!isPaused` starts/resumes the timer)
  - `frontend/src/app/components/ui/Toast.tsx:44-45`: `const elapsed = Date.now() - lastStartRef.current; remainingTimeRef.current = Math.max(0, remainingTimeRef.current - elapsed);` (subtracts elapsed time on pause)
- **0b (History swipe guards):**
  - Open click suppressed after swipe ends: `frontend/src/app/components/HistoryRow.tsx:94` (`didSwipeRef.current = true;`) and `123-126` (`if (didSwipeRef.current) { didSwipeRef.current = false; return; }`).
  - Revealed action closes on scroll: `frontend/src/app/components/HistoryDrawer.tsx:257-264` (`scrollEl.addEventListener('scroll', handleScroll, { passive: true })` calling `setSwipedScanId(null)`).
  - Revealed action closes on another row's touch: `frontend/src/app/components/HistoryRow.tsx:68-70` (`if (!isSwipedOpen) { onSwipeOpenChange(null); }`).
  - Reduced motion removes the slide: `frontend/src/app/components/HistoryRow.tsx:161` (`motion-reduce:transition-none`).

---

## Backend Inspection (`backend/app/api/profile.py`, `models.py`, `profile_repository.py`, `profile_store.py`)

1. **Exact profile fields & types (`DietaryProfile` in `models.py:23-26`):**
   - `allergies`: `List[str]` (default `[]`)
   - `is_diabetic`: `bool` (default `False`)
   - `is_vegan`: `bool` (default `False`)
2. **Exact allergen strings accepted by backend vs Stitch's 9 chips:**
   - `profile_repository.save_profile` (`profile_repository.py:59-60`) strips & lowercases each allergy string and validates against `VALID_ALLERGENS` (`profile_store.py:5-18`):
     `{"milk", "eggs", "fish", "crustaceans", "crustacean shellfish", "tree nuts", "peanuts", "peanut", "wheat", "soybeans", "soy", "sesame"}`.
   - Stitch's 9 chips use Title Case labels: `Milk`, `Eggs`, `Fish`, `Crustaceans`, `Tree Nuts`, `Peanuts`, `Wheat`, `Soybeans`, `Sesame`.
   - Existing `ProfileDrawer.tsx:14-24` maps lowercase canonical IDs (`'milk'`, `'eggs'`, `'fish'`, `'crustaceans'`, `'tree nuts'`, `'peanuts'`, `'wheat'`, `'soybeans'`, `'sesame'`) to those 9 labels.
   - **Normalization rule:** When comparing or loading from backend, normalize incoming strings (`trim().toLowerCase()`, mapping alias `'crustacean shellfish' -> 'crustaceans'`, `'peanut' -> 'peanuts'`, `'soy' -> 'soybeans'`). On `PUT /api/profile`, send canonical lowercase IDs (`'milk'`, `'tree nuts'`, etc.).
3. **What `GET /api/profile` returns when no profile exists yet, and what `PUT /api/profile` returns:**
   - `GET /api/profile` returns `DietaryProfile()` -> `{"allergies": [], "is_diabetic": false, "is_vegan": false}`.
   - `PUT /api/profile` returns the saved `DietaryProfile` JSON (`{"allergies": [...], "is_diabetic": ..., "is_vegan": ...}`), or HTTP 400 on `ValueError`.
4. **Extra fields not in Stitch design:**
   - **None.** `DietaryProfile` has only `allergies`, `is_diabetic`, and `is_vegan`.

---

## Screen-to-Component Mapping (Stitch Screens 52–62)

| # | Stitch Folder | Status | Target Component(s) | Exact Quoted Copy & Notes |
|---|---|---|---|---|
| 52 | `profile_default_desktop` | Planned | `ProfileDrawer`, `DrawerSheet`, `Switch`, `Chip`, `Button` | Title `"Profile"`, truncated email, close `aria-label="Close profile"`. Section `"Dietary profile"`: `"Diabetic"` (`"Off"`/`"On"`, `"Sugar-related items rise one tier. High stays high."`), `"Vegan"` (`"Off"`/`"On"`, `"Animal-derived items add 15 and a Not vegan flag."`). Section `"Allergy tags"` (`"A match caps the score at 40."`) + 9 chips. Lock row: `"Your photo is not stored."`. Footer: `"Save"` (disabled when clean), `"Sign Out"`. |
| 53 | `profile_default_mobile` | Planned | `ProfileDrawer`, `DrawerSheet` | Mobile bottom sheet (`rounded-t-[28px]`, grabber), pinned bottom footer with safe-area padding. |
| 54 | `profile_loading` | Planned | `ProfileDrawer`, `Skeleton` | `aria-busy="true"`, Sand-on-Cream pulsing skeleton switches (`h-[52px]`), 9 chip skeletons (`h-[44px]`), footer button skeletons. |
| 55 | `profile_edited` | Planned | `ProfileDrawer`, `Switch`, `Chip`, `Button` | Dirty state: `"Save"` enabled (`bg-tangerine text-cream`); selected chips show check icon + `bg-deep-teal text-cream`. |
| 56 | `profile_saving` | Planned | `ProfileDrawer`, `Button` | While `PUT` in flight: all switches, chips, and `"Save"` disabled (`opacity-80`), `"Save"` shows inline spinner + `"Save"` (`aria-busy="true"`). Close attempts ignored while saving. |
| 57 | `profile_saved_toast` | Planned | `ProfileDrawer`, `Toast` | `"Save"` returns to disabled (clean snapshot updated), drawer stays open, Deep Teal `Toast` shows check icon + `"Profile saved"`. |
| 58 | `profile_error` | Planned | `ProfileDrawer`, `Alert` | `role="alert"` Cream card with `border-l-4 border-l-tangerine`: `"Couldn't save your profile. Try again."` Inputs & `"Save"` re-enabled. |
| 59 | `profile_load_failed_desktop` | Planned | `ProfileDrawer`, `Alert`, `Button` | `role="alert"` card: `"Couldn't load your profile."` + `"Try again"` button. Controls hidden; `"Save"` remains `disabled`. |
| 60 | `profile_load_failed_mobile` | Planned | `ProfileDrawer`, `Alert`, `Button` | Same load-failed alert in mobile sheet; controls hidden; `"Save"` disabled. |
| 61 | `profile_discard_changes_desktop` | Planned | `ProfileDrawer`, `ConfirmDialog` | Centered dialog: `"Discard changes?"`, `"Discard"` (Cream outline), `"Keep editing"` (Tangerine primary). |
| 62 | `profile_discard_changes_mobile` | Planned | `ProfileDrawer`, `ConfirmDialog` | Same `"Discard changes?"` dialog on mobile. |

---

## Global Constraints & Assumptions

1. **`Switch` & `Chip` reuse:** Inspect `ui/Switch.tsx` and `ui/Chip.tsx` (already supports `variant="allergy"`; add check icon when `active` if not already present, keeping existing `Chip` API backward-compatible).
2. **`DrawerSheet` header email / close:** `DrawerSheet` currently accepts `title: string`. Add optional `subtitle?: string` (truncated with `truncate`) and `closeLabel?: string` to `DrawerSheetProps` (additive, zero breaking changes) so `ProfileDrawer` renders the truncated user email under `"Profile"` and `aria-label="Close profile"`.
3. **Reload on open & sign-out reset:** Every time `isOpen` becomes `true`, fetch `GET /api/profile` via `apiFetch('/api/profile')` (using relative `/api/profile` or existing `API_BASE`? Wait: check how `useScanStream.ts` / `HistoryDrawer.tsx` calls `apiFetch` — `HistoryDrawer.tsx` uses `/api/scans`, let's verify `next.config.ts` rewrites vs `API_BASE` before editing!). On `auth:signed-out`, clear `profile`, `savedSnapshot`, `loadError`, `saveError`, and `scanTimeProfileRef`.
4. **Profile-changed banner (Behavior 8):**
   - `page.tsx` tracks `savedProfile: DietaryProfile | null` (updated whenever `ProfileDrawer` loads or saves, or fetched lazily if needed when a scan starts) and `scanTimeProfileRef` (captured when a live scan starts; if `savedProfile` was `null` then, captured when the result first arrives).
   - For **reopened scans from History**, `GET /api/scans/{scan_id}` does not store which profile snapshot was active at the time of that scan. As a **conservative approximation**, if `isLiveScan === false` (reopened scan) and the user saves a profile change while that result is displayed, set `profileChangedSinceScan = true`.
   - For **live scans**, set `profileChangedSinceScan = true` after a successful Save ONLY if the newly saved profile differs from `scanTimeProfileRef.current` (canonicalized comparison of `is_diabetic`, `is_vegan`, and sorted normalized `allergies`).
   - Dismissing the banner (`onDismissProfileChanged`) sets `profileChangedSinceScan = false` until the next profile save or new scan. No Rescore button, no scoring endpoint call.
5. **ConfirmDialog button emphasis:** Stitch 61/62 puts `"Discard"` on the left (Cream outline) and `"Keep editing"` on the right (Tangerine). Using `ConfirmDialog` (`isDestructive={false}` or matching Stitch's primary `"Keep editing"` / secondary `"Discard"` or `ConfirmDialog`'s `confirmText="Discard"`, `cancelText="Keep editing"`). We will pass `title="Discard changes?"`, `description=""`, `confirmText="Discard"`, `cancelText="Keep editing"`.
6. **Copy completeness:** Every string in screens 52–62 is present in Stitch HTML; zero copy needs to be invented.

---

## Tasks

### Task 1: Check `Switch.tsx`, `Chip.tsx`, `DrawerSheet.tsx` & API URL convention
- Read `Switch.tsx` and `next.config.ts` to verify `Switch` props and `/api/profile` proxy vs `API_BASE`.
- Add optional `subtitle?: string` and `closeLabel?: string` to `DrawerSheet.tsx` (additive).
- Ensure `Chip` (`variant="allergy"`) renders a check icon when `active === true` so selection never relies on color alone.

### Task 2: Rebuild `ProfileDrawer.tsx`
- Export `areProfilesEqual(a, b)`, `normalizeAllergies(list)`, and `ProfileDrawerContent` (for static `dev-preview`).
- Implement `ProfileDrawer` with:
  - Fresh `GET /api/profile` on open (`loading`, `loadError` with `"Couldn't load your profile."` + `"Try again"`, hiding controls & disabling `"Save"` on load error).
  - Dirty tracking against `savedSnapshot`.
  - `PUT /api/profile` on `"Save"` (`isSaving` disables all controls + `"Save"` shows spinner + ignores close attempts; success updates `savedSnapshot`, shows `"Profile saved"` Toast, calls `onProfileSaved?.(saved)`; error shows `"Couldn't save your profile. Try again."` Alert and re-enables inputs & Save).
  - Dirty close confirmation via `ConfirmDialog` (`"Discard changes?"`).
  - `"Sign Out"` button calling `signOut()` from `useAuth` and resetting state; `"auth:signed-out"` listener clearing all profile state.

### Task 3: Wire `page.tsx` & Extend `dev-preview/page.tsx`
- In `page.tsx`, track `scanTimeProfileRef` + `profileChangedSinceScan`, pass `onProfileLoaded` / `onProfileSaved` to `ProfileDrawer`, and pass `profileChangedSinceScan` + `onDismissProfileChanged` to `ResultsView`.
- In `dev-preview/page.tsx`, add Batch 6 static sections (`profile_default`, `profile_edited`, `profile_saving`, `profile_saved_toast`, `profile_error`, `profile_loading`, `profile_load_failed`, `profile_discard_changes`).

### Task 4: Verification & Commit (`verification-before-completion`)
- Run `cd frontend; npm run build` (must exit 0 on first run).
- Run greps for hex literals outside `@theme`, raw `fetch(`, and non-token colors.
- Run `curl` against `/dev-preview` in dev (`200`) and prod (`404`).
- Commit once and present the Final Report with all traces and pasted outputs.
