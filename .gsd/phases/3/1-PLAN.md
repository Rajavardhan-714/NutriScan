# Phase 3: Frontend Auth Flow (Approach B)

## Objective
Integrate Supabase email authentication into the Next.js frontend using Approach B (an in-place Apple HIG tactile auth sheet), manage session state with `@supabase/ssr`, forward JWT bearer tokens on all backend API calls, and provide seamless sign-in, sign-up, and sign-out capabilities.

---

## Wave 1: Foundation (Client, Context & Authorized Fetch)

### Plan 3.1: Supabase Browser Client & AuthProvider
- **Goal:** Install Supabase dependencies, configure browser client, and implement `AuthProvider` context.
- **Tasks:**
  1. Install `@supabase/ssr` and `@supabase/supabase-js`.
  2. Create `frontend/.env.local.example` with Supabase URL & Anon Key.
  3. Create `frontend/src/lib/supabase.ts` with browser client and fallback safety.
  4. Create `frontend/src/app/providers/AuthProvider.tsx` exposing `useAuth()`.
  5. Wrap `frontend/src/app/layout.tsx` with `<AuthProvider>`.

### Plan 3.2: Authorized Fetch Client (`apiFetch`)
- **Goal:** Centralized `apiFetch` that injects JWT bearer tokens into requests and traps 401s.
- **Tasks:**
  1. Create `frontend/src/app/lib/apiFetch.ts`.
  2. Hook up 401 interception to notify `AuthProvider` via `nutriscan:auth-required`.
  3. Verify clean TypeScript compilation (`npm run build`).

---

## Wave 2: UI Components & Integration

### Plan 3.3: Apple HIG Auth Sheet & Scanner Gating
- **Goal:** Build the in-place tactile Auth Sheet component and gate unauthenticated actions.
- **Tasks:**
  1. Create `frontend/src/app/components/AuthSheet.tsx` (Sign In / Sign Up toggle, tactile springs, error banner, email confirmation prompt).
  2. Update `frontend/src/app/components/Scanner.tsx` to pre-intercept unauthenticated uploads/drops.
  3. Update `frontend/src/app/page.tsx` header with user email pill and sign-out action.

### Plan 3.4: Wire `apiFetch` across Existing Components & Verification
- **Goal:** Replace raw `fetch()` calls in scan streaming, profile, and history drawers.
- **Tasks:**
  1. Migrate `frontend/src/app/useScanStream.ts` to `apiFetch`.
  2. Migrate `frontend/src/app/components/ProfileDrawer.tsx` to `apiFetch`.
  3. Migrate `frontend/src/app/components/HistoryDrawer.tsx` to `apiFetch`.
  4. Run `npm run build` and `pytest.exe` to verify zero regressions.
