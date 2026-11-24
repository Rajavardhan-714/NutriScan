# Frontend Auth Flow (NutriScan) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Native execution mode. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrate Supabase authentication into the Next.js frontend using Approach B (tactile Apple HIG in-place auth sheet), forwarding JWT bearer tokens on all backend API requests and managing session state.

**Architecture:** Client-side auth via `@supabase/ssr` wrapped in React `AuthProvider` context. Centralized `apiFetch` client in `frontend/src/lib/apiFetch.ts` that injects `Authorization: Bearer <session.access_token>` into every request (including SSE streams) and dispatches `auth:required` on 401 to prompt re-authentication. Header displays user email pill and sign-out action; scanner and drawers prompt the auth sheet if interacted with while unauthenticated.

**Tech Stack:** Next.js 16.4.2 (App Router), React 19.3.0, TypeScript 5, Tailwind CSS v4, `@supabase/ssr`, `@supabase/supabase-js`.

**Spec:** [docs/superpowers/specs/2026-11-21-frontend-auth-design.md](file:///c:/Users/rajavardhan%20reddy/Documents/NutriScan/docs/superpowers/specs/2026-11-21-frontend-auth-design.md)

## Global Constraints

- Platform: Next.js 16.4.2 App Router with React 19.3.0.
- Single lib directory: Both `supabase.ts` and `apiFetch.ts` reside in `frontend/src/lib/`.
- SSE Streaming: `apiFetch` + `ReadableStream` (`response.body.getReader()`) is chosen instead of `@microsoft/fetch-event-source` because `useScanStream.ts` already implements a `fetch` + `ReadableStream` SSE reader; native `apiFetch` passes auth headers directly with zero extra dependencies.
- Mobile-first responsive: 375px through 1440px viewport.
- Accessibility: `role="dialog"`, `aria-modal="true"`, focus trap, focus restoration to trigger, and `motion-reduce:animate-none`.
- Zero image persistence: no client or backend storage of label images.
- No guest scanning: PRD constraint A5.
- Build cleanliness: `cd frontend; npm run build` must exit 0 with zero TypeScript or lint errors.
- Test integrity: Full backend test suite `& "backend\.venv\Scripts\pytest.exe"` must pass (51/51).

## Review Focus

1. **Missing Supabase environment variables during build:** `frontend/src/lib/supabase.ts` must use fallback placeholder strings (`https://placeholder.supabase.co` and `placeholder-anon-key`) and a console warning so `npm run build` never crashes in CI/build environments.
2. **Supabase project requiring email verification vs duplicate email:** `AuthSheet` must check `data.user?.identities?.length === 0` to flag duplicate accounts as an error, and `data.session === null` to display the "Check your email for confirmation" banner.
3. **Expired or revoked JWT on API calls:** `apiFetch` must dispatch `window.dispatchEvent(new CustomEvent('auth:required'))` on 401 so `AuthProvider` can open `AuthSheet`, failing fast without unhandled crashes.
4. **Sign-out state cleanup:** Clicking "Sign Out" must clear session, reset scan history/profile in-memory states, and close any open drawers.
5. **Scanner gating coverage:** Scanner must gate button clicks ("Take Photo", "Upload Image"), drag-and-drop drop events, and programmatic file input triggers (`input.click()`), opening `AuthSheet`.

---

### Task 1: Supabase Dependencies & Client Initializer

**Files:**
- Modify: `frontend/package.json`
- Create: `frontend/.env.local.example`
- Create: `frontend/src/lib/supabase.ts`

**Interfaces:**
- Produces: `createClient(): SupabaseClient` in `frontend/src/lib/supabase.ts` for browser-side authentication.

- [ ] **Step 1: Install `@supabase/ssr` and `@supabase/supabase-js`**
  Run: `cd frontend; npm install @supabase/ssr @supabase/supabase-js`
  Verify: `package.json` includes `@supabase/ssr` and `@supabase/supabase-js`.

- [ ] **Step 2: Create `.env.local.example`**
  Add keys:
  ```env
  NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
  NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
  NEXT_PUBLIC_API_URL=http://localhost:8000
  ```

- [ ] **Step 3: Implement `frontend/src/lib/supabase.ts`**
  Initialize browser Supabase client using `createBrowserClient` with graceful fallbacks:
  ```typescript
  import { createBrowserClient } from '@supabase/ssr';

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key';

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    if (typeof window !== 'undefined') {
      console.warn('Supabase environment variables are missing; using fallback placeholders.');
    }
  }

  export function createClient() {
    return createBrowserClient(supabaseUrl, supabaseAnonKey);
  }
  ```

- [ ] **Step 4: Commit**
  ```bash
  & "C:\Program Files\Git\bin\git.exe" add frontend/package.json frontend/package-lock.json frontend/.env.local.example frontend/src/lib/supabase.ts
  & "C:\Program Files\Git\bin\git.exe" commit -m "feat(auth): install supabase dependencies and configure browser client with fallback"
  ```

---

### Task 2: AuthProvider Context & Hook

**Files:**
- Create: `frontend/src/app/providers/AuthProvider.tsx`
- Modify: `frontend/src/app/layout.tsx:20-28`

**Interfaces:**
- Consumes: `createClient()` from `frontend/src/lib/supabase.ts`.
- Produces: `useAuth(): AuthContextType` and `<AuthProvider>` component wrapping the application.

- [ ] **Step 1: Implement `frontend/src/app/providers/AuthProvider.tsx`**
  Define `AuthContextType`:
  ```typescript
  export interface AuthContextType {
    user: User | null;
    session: Session | null;
    isLoading: boolean;
    authSheetOpen: boolean;
    setAuthSheetOpen: (open: boolean) => void;
    signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
    signUp: (email: string, password: string) => Promise<{ error: Error | null; requiresConfirmation?: boolean; duplicateEmail?: boolean }>;
    signOut: () => Promise<void>;
    getToken: () => Promise<string | null>;
  }
  ```
  Implement `AuthProvider`:
  - Initialize client via `createClient()`.
  - Listen to `supabase.auth.onAuthStateChange((_event, session) => { ... })`.
  - Listen to window event `auth:required`: `window.addEventListener('auth:required', () => setAuthSheetOpen(true))`.
  - Implement `signIn` via `supabase.auth.signInWithPassword({ email, password })`.
  - Implement `signUp`:
    - If `data.user?.identities && data.user.identities.length === 0`: return `{ error: new Error('An account with this email already exists.'), duplicateEmail: true }`.
    - Else if `data.user && !data.session`: return `{ error: null, requiresConfirmation: true }`.
  - Implement `signOut` via `supabase.auth.signOut()` and dispatch custom event `auth:signed-out`.
  - Expose `useAuth()` hook.

- [ ] **Step 2: Wrap Root Layout with `AuthProvider` in `frontend/src/app/layout.tsx`**
  Wrap `{children}` with `<AuthProvider>`.

- [ ] **Step 3: Commit**
  ```bash
  & "C:\Program Files\Git\bin\git.exe" add frontend/src/app/providers/AuthProvider.tsx frontend/src/app/layout.tsx
  & "C:\Program Files\Git\bin\git.exe" commit -m "feat(auth): implement AuthProvider context with 401 listener and useAuth hook"
  ```

---

### Task 3: Authorized API Client Wrapper (`apiFetch`) & Checkpoint 1

**Files:**
- Create: `frontend/src/lib/apiFetch.ts`

**Interfaces:**
- Consumes: `createClient()` from `frontend/src/lib/supabase.ts`.
- Produces: `apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>`

- [ ] **Step 1: Implement `apiFetch` in `frontend/src/lib/apiFetch.ts`**
  - Read access token from `createClient().auth.getSession()`.
  - Construct headers: inject `Authorization: Bearer <token>` when available.
  - Call native `fetch(input, init)`.
  - If status === 401:
    - If `typeof window !== 'undefined'`, dispatch `window.dispatchEvent(new CustomEvent('auth:required'))`.
  - Return the `Response` object directly so callers can inspect or consume body streams (`response.body.getReader()`).

- [ ] **Step 2: Commit**
  ```bash
  & "C:\Program Files\Git\bin\git.exe" add frontend/src/lib/apiFetch.ts
  & "C:\Program Files\Git\bin\git.exe" commit -m "feat(auth): implement apiFetch in frontend/src/lib with auth:required event dispatch"
  ```

- [ ] **Step 3: Checkpoint 1 Verification**
  - Run: `cd frontend; npm run build` (Must exit 0 with 0 TS errors)
  - Run: `& "backend\.venv\Scripts\pytest.exe"` (Must pass 51/51 tests)

---

### Task 4: Accessible Apple HIG Auth Sheet Component

**Files:**
- Create: `frontend/src/app/components/AuthSheet.tsx`

**Interfaces:**
- Consumes: `useAuth()` from `frontend/src/app/providers/AuthProvider.tsx`.
- Produces: `<AuthSheet />` modal component with full accessibility, focus trapping, tactile springs, and duplicate/confirmation states.

- [ ] **Step 1: Implement `frontend/src/app/components/AuthSheet.tsx`**
  - Check `authSheetOpen` from `useAuth()`. If false, return `null`.
  - Accessibility:
    - Container: `role="dialog"`, `aria-modal="true"`, `aria-labelledby="auth-sheet-title"`.
    - Focus trap: retain focus inside the modal; listen for Escape key to close.
    - Focus restoration: save `document.activeElement` when opened, restore focus to it on close.
    - Motion: use `animate-spring-in motion-reduce:animate-none`.
  - Dismissible: Top-right `✕` button (`aria-label="Close authentication sheet"`), backdrop click, Escape key.
  - Tabs: "Sign In" vs "Create Account".
  - Form:
    - Email (`type="email"`, `autoComplete="email"`, required).
    - Password (`type="password"`, `autoComplete="current-password"`, minLength 6, required).
    - Submit button with spinner when `loading`, disabled during submit.
  - Error and Status Banners:
    - Duplicate email error if `duplicateEmail` detected.
    - General auth error alert.
    - "Check your email for confirmation link" notice when `requiresConfirmation` is true.

- [ ] **Step 2: Commit**
  ```bash
  & "C:\Program Files\Git\bin\git.exe" add frontend/src/app/components/AuthSheet.tsx
  & "C:\Program Files\Git\bin\git.exe" commit -m "feat(auth): create accessible Apple HIG AuthSheet component"
  ```

---

### Task 5: Scanner Auth Gating & Header User Navigation

**Files:**
- Modify: `frontend/src/app/components/Scanner.tsx`
- Modify: `frontend/src/app/page.tsx`

**Interfaces:**
- Consumes: `useAuth()` and `<AuthSheet />`.
- Produces: Complete pre-selection auth gating (buttons, drag/drop, programmatic clicks) and header user state with sign-out cleanup.

- [ ] **Step 1: Update `Scanner.tsx` for pre-selection auth gating**
  - Consume `useAuth()` inside `Scanner.tsx`.
  - File input ref click handler: wrap triggers (`onPickPhoto`, `onUploadFile`) to check `if (!user) { setAuthSheetOpen(true); return; }`.
  - Prevent programmatic `input.click()` when `!user`.
  - Drag-and-drop: in `onDrop`, if `!user`, prevent default, do not read files, and call `setAuthSheetOpen(true)`.

- [ ] **Step 2: Update `frontend/src/app/page.tsx`**
  - Consume `useAuth()` and render `<AuthSheet />`.
  - Listen for `auth:signed-out`: clear in-memory scan details, reset state, close `ProfileDrawer` and `HistoryDrawer`.
  - Header right controls:
    - If `user`: Render user email pill and compact "Sign Out" button.
    - If `!user`: Render "Sign In" button that calls `setAuthSheetOpen(true)`.
    - History & Profile buttons: If clicked while `!user`, call `setAuthSheetOpen(true)` instead of opening the drawers.

- [ ] **Step 3: Commit**
  ```bash
  & "C:\Program Files\Git\bin\git.exe" add frontend/src/app/components/Scanner.tsx frontend/src/app/page.tsx
  & "C:\Program Files\Git\bin\git.exe" commit -m "feat(auth): implement full scanner auth gating and header user state"
  ```

---

### Task 6: Wire `apiFetch` across Existing Components & Checkpoint 2

**Files:**
- Modify: `frontend/src/app/useScanStream.ts`
- Modify: `frontend/src/app/components/ProfileDrawer.tsx`
- Modify: `frontend/src/app/components/HistoryDrawer.tsx`

**Interfaces:**
- Consumes: `apiFetch` from `frontend/src/lib/apiFetch.ts`.
- Produces: 100% authenticated backend requests without raw `fetch()`.

- [ ] **Step 1: Migrate `useScanStream.ts` to `apiFetch`**
  - Import `apiFetch` from `@/lib/apiFetch`.
  - Replace `fetch(`${API_BASE}/api/scans`...)` with `apiFetch`.
  - Replace `fetch(`${API_BASE}/api/scans/${scan_id}/stream`...)` with `apiFetch` (SSE stream reading `response.body.getReader()`).
  - Replace ingredient patch, undo, and scan detail `fetch` calls with `apiFetch`.

- [ ] **Step 2: Migrate `ProfileDrawer.tsx` to `apiFetch`**
  - Import `apiFetch` from `@/lib/apiFetch`.
  - Replace GET and PUT `/api/profile` `fetch` calls with `apiFetch`.
  - Listen for `auth:signed-out` to reset profile state.

- [ ] **Step 3: Migrate `HistoryDrawer.tsx` to `apiFetch`**
  - Import `apiFetch` from `@/lib/apiFetch`.
  - Replace GET and DELETE `/api/scans` `fetch` calls with `apiFetch`.
  - Listen for `auth:signed-out` to clear history state.

- [ ] **Step 4: Commit**
  ```bash
  & "C:\Program Files\Git\bin\git.exe" add frontend/src/app/useScanStream.ts frontend/src/app/components/ProfileDrawer.tsx frontend/src/app/components/HistoryDrawer.tsx
  & "C:\Program Files\Git\bin\git.exe" commit -m "feat(auth): wire apiFetch across useScanStream, ProfileDrawer, and HistoryDrawer"
  ```

- [ ] **Step 5: Checkpoint 2 Verification**
  - Run: `cd frontend; npm run build` (Must exit 0 with 0 TS errors)
  - Run: `& "backend\.venv\Scripts\pytest.exe"` (Must pass 51/51 tests)

---

### Task 7: Full Stack Integration, Browser Verification & Final Report

**Files:**
- Verification only

- [ ] **Step 1: Check for remaining raw `fetch()` calls to backend**
  Verify with ripgrep/powershell that no raw `fetch` to `${API_BASE}` remains in `frontend/src/app/`.

- [ ] **Step 2: Run Final Build Verification**
  Run: `cd frontend; npm run build` (Must pass with 0 errors)

- [ ] **Step 3: Run Final Backend Test Verification**
  Run: `& "backend\.venv\Scripts\pytest.exe"` (Must pass 51/51)

- [ ] **Step 4: Verify Browser UI at 375px & 1440px**
  Verify action-triggered gating and modal dismissibility.

- [ ] **Step 5: Compile Final Report**
  Report changed files, SSE approach, build & pytest results, and JWT verification check finding.
