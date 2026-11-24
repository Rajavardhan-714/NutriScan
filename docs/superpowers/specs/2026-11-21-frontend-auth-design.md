# Phase 3 Design Document: Frontend Auth Flow (NutriScan)

## Intent & The Why

NutriScan is a privacy-first food label safety scoring application. In Phase 1 and Phase 2, backend database schemas with Row Level Security (RLS) and authenticated FastAPI endpoints guarded by JWT bearer tokens were fully implemented. 

However, the frontend currently sends raw unauthenticated `fetch()` calls to the backend and does not provide any user interface for logging in, signing up, or managing an authentication session. As a result, all backend requests fail with HTTP 401 Unauthorized unless authenticated.

The goal of Phase 3 is to integrate Supabase authentication into the Next.js frontend using **Approach B** (an in-place Apple HIG tactile auth sheet/modal) so users can sign up, sign in, maintain their session across page refreshes, automatically authenticate all backend API requests via JWT forwarding, and sign out easily.

---

## Goals, Non-Goals, & Anti-Goals

### Goals
1. **Seamless Session Management:** Client-side authentication state managed via `@supabase/ssr` and React Context (`AuthProvider`), persisting sessions across page reloads and browser restarts.
2. **Transparent API Authorization:** A centralized `apiFetch` wrapper in `frontend/src/lib/apiFetch.ts` that automatically injects `Authorization: Bearer <session.access_token>` on all requests to the backend (`/api/scans`, `/api/profile`, etc.), including SSE streaming.
3. **Apple HIG In-Place Auth Sheet (Approach B):** An elegant, backdrop-blurred auth sheet with smooth spring animations (`damping: 1.0, response: 0.35s`), dismissible (close `✕`, Escape key, backdrop tap), tabbed toggle between "Sign In" and "Create Account", and inline error messaging. Full accessibility: `role="dialog"`, `aria-modal="true"`, focus trap, focus restoration to trigger on close, and `motion-reduce:transition-none` respecting `prefers-reduced-motion`.
4. **Header Navigation User State:** Display authenticated user identity (email badge/pill) with a clear, one-tap "Sign Out" action; if unauthenticated, display a "Sign In" button that triggers the sheet.
5. **Action-Triggered Auth Gating:** Unauthenticated users can view the home interface freely; attempting to upload/scan an image (button click, drag-and-drop, or programmatic input trigger), open History, or open Profile prompts the Auth Sheet immediately.
6. **Robust Sign-Up & Edge-Case Handling:**
   - Auto-confirm enabled: `signUp()` returns session immediately, logging the user in.
   - Email verification required: `data.session === null` displays a "Check your email for confirmation" banner.
   - Duplicate email detection: `data.user?.identities?.length === 0` indicates duplicate account in Supabase; displays clear inline error.
   - 401 Unauthorized: `apiFetch` dispatches `window.dispatchEvent(new CustomEvent('auth:required'))`, which `AuthProvider` listens for to open the sheet, failing fast without fragile request replay.
   - Sign-out: Clears user session, resets in-memory history and profile state, and closes any open drawers.
7. **Build & Test Reliability:** Graceful fallback in `createClient()` with placeholder strings and console warning when Supabase env vars are missing so static builds (`npm run build`) never fail. Zero TypeScript errors and 51/51 backend test pass.

### Non-Goals
1. **OAuth / Social Logins:** No Google, Apple, or GitHub OAuth in this MVP phase (pure email + password as specified in PRD).
2. **Password Reset / Magic Links:** Deferred beyond MVP core loop.
3. **Guest Scanning:** Explicitly ruled out by PRD constraint A5 (authentication required to scan).
4. **Route-based `/login` Page:** No separate full-page route or redirect that strips application context.
5. **Complex Request Replay Queues:** 401 errors prompt re-authentication rather than holding paused network streams in flight.

### Anti-Goals
1. **Token Leaks:** Storing raw JWT tokens in insecure `localStorage` outside Supabase's secure client storage management.
2. **Jarring Navigation:** Full-page reloads or abrupt redirect flashes when authentication expires or is required.
3. **Image Retention:** Caching or storing uploaded label images on the frontend or backend (zero-storage invariant).

---

## Constraints

- **Framework:** Next.js 16.4.2 (App Router), React 19.3.0, TypeScript 5.
- **Styling:** Tailwind CSS v4, adhering to Apple Human Interface Guidelines (clean typography, glassmorphism, subtle borders `border-white/10`, spring motion, dark-mode first `#0a0d14`).
- **Backend API:** FastAPI running on `http://localhost:8000` (or `NEXT_PUBLIC_API_URL`), expecting `Authorization: Bearer <JWT>` where the JWT contains `sub`, `email`, and `aud: "authenticated"`.
- **Supabase Client:** `@supabase/ssr` package for browser-safe client initialization matching Supabase best practices.
- **Single Lib Directory:** All shared utilities live in `frontend/src/lib/` (`supabase.ts`, `apiFetch.ts`).
- **Responsive Viewport:** 375px mobile through 1440px desktop.

---

## Approaches Evaluated

| Approach | Description | Verdict | Reason |
|---|---|---|---|
| **Approach A: Full Route Redirect (`/login`)** | Next.js middleware detects missing session and redirects all unauthenticated traffic to `/login`. | ❌ Rejected | Disruptive UX; destroys camera/scanner context; feels like legacy enterprise web rather than a fluid Apple HIG utility app. |
| **Approach B: In-Place Apple HIG Auth Sheet (Selected)** | User lands on the app immediately. If unauthenticated, an elegant spring-animated modal sheet appears over the scanner. Header shows auth status. API calls forward JWT. | ✅ **Selected** | Aligns with PRD mobile-first Apple HIG design, keeps scanning context visible under blur, provides instantaneous sign-in/sign-up without navigation resets. |
| **Approach C: Guest Scan with Delayed Auth Gate** | Allow guests to scan and view preliminary scores, but block detailed ingredient explanations and history behind an auth wall. | ❌ Rejected | Violates PRD A5 strict requirement ("no guest scanning; authentication required before scan"). |

---

## Architectural & Technical Design

### 1. Supabase Client Configuration
- **File:** `frontend/src/lib/supabase.ts`
- Utilizes `@supabase/ssr`'s `createBrowserClient`.
- Uses placeholder strings (`https://placeholder.supabase.co` and `placeholder-anon-key`) with a console warning when env vars are undefined, preventing build failures during static analysis.

### 2. Context & State (`AuthProvider`)
- **File:** `frontend/src/app/providers/AuthProvider.tsx`
- Wraps application root (`layout.tsx`).
- Subscribes to `supabase.auth.onAuthStateChange((_event, session) => { ... })`.
- Listens to window event `auth:required` dispatched by `apiFetch` and opens the sheet.
- Exposes `useAuth()` hook:
  ```typescript
  interface AuthContextType {
    user: User | null;
    session: Session | null;
    isLoading: boolean;
    authSheetOpen: boolean;
    setAuthSheetOpen: (open: boolean) => void;
    signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
    signUp: (email: string, password: string) => Promise<{ error: Error | null; requiresConfirmation?: boolean }>;
    signOut: () => Promise<void>;
  }
  ```

### 3. Authorized Fetch Wrapper (`apiFetch`) & SSE Streaming
- **File:** `frontend/src/lib/apiFetch.ts`
- Thin wrapper over global `fetch()`:
  - Retrieves active access token from Supabase session.
  - Injects `Authorization: Bearer <token>` into `headers`.
  - On HTTP 401: dispatches `window.dispatchEvent(new CustomEvent('auth:required'))`, triggering `AuthProvider` to open the sheet, and returns response cleanly.
  - SSE Streaming Choice: Native `apiFetch` + `ReadableStream` (`response.body.getReader()`). Standard `EventSource` cannot send custom headers, but `useScanStream.ts` already implements a `fetch` + `ReadableStream` SSE reader. By calling `apiFetch` for `/api/scans/{id}/stream`, auth headers are forwarded seamlessly without introducing extra dependencies like `@microsoft/fetch-event-source`.

### 4. Auth Sheet Component (`AuthSheet`)
- **File:** `frontend/src/app/components/AuthSheet.tsx`
- Rendered conditionally when `authSheetOpen` is true.
- **Accessibility:**
  - `role="dialog"`, `aria-modal="true"`, `aria-labelledby="auth-title"`.
  - Traps focus within modal while open and restores focus to the triggering element upon closure.
  - Dismissible via close button (`✕`), backdrop click, or Escape key.
  - Honors `prefers-reduced-motion` using Tailwind `motion-reduce:animate-none`.
- **UI Elements:**
  - Backdrop blur overlay (`backdrop-blur-md bg-black/60`).
  - Glass card with spring animation (`animate-spring-in`).
  - Toggle between **"Sign In"** and **"Create Account"**.
  - Form fields: Email input and Password input with clear labels, autocomplete tags, and client validation.
  - Submit button with loading spinner state and tactile spring response.
  - Inline error alert for invalid credentials or duplicate accounts (`identities.length === 0`).
  - Informative banner if email confirmation is required: *"Check your email for the confirmation link to sign in."*

### 5. Header Navigation & User Pill
- **File:** `frontend/src/app/page.tsx`
- Header controls:
  - If authenticated: Displays user pill with email and a "Sign Out" button.
  - Sign-out triggers `signOut()`, clears in-memory history and profile state, and closes any open drawers.
  - If unauthenticated: Displays a prominent "Sign In" button that opens `AuthSheet`.
  - "History" and "Profile" buttons check auth: if clicked while logged out, opens `AuthSheet`.

### 6. Scanner Pre-Interception & Component Migration
- **Scanner Pre-Interception (`frontend/src/app/components/Scanner.tsx`):**
  - Unauthenticated interaction is intercepted before opening the OS file dialog:
    - Button clicks ("Take Photo", "Upload Image")
    - Drag-and-drop drop events (`onDrop`)
    - Any direct or programmatic trigger on the file input (`input.click()`)
    - All call `setAuthSheetOpen(true)` and prevent file selection.
- **Replace raw `fetch()` calls with `apiFetch` in `frontend/src/lib/apiFetch.ts`:**
  - `frontend/src/app/useScanStream.ts`:
    - `POST /api/scans` (upload & initiate scan)
    - `GET /api/scans/{id}/stream` (SSE event stream via fetch + ReadableStream)
    - `PATCH /api/scans/{id}/ingredients` (ingredient corrections)
    - `POST /api/scans/{id}/undo` (undo corrections)
    - `GET /api/scans/{id}` (load specific scan details)
  - `frontend/src/app/components/ProfileDrawer.tsx`:
    - `GET /api/profile`
    - `PUT /api/profile`
  - `frontend/src/app/components/HistoryDrawer.tsx`:
    - `GET /api/scans`
    - `DELETE /api/scans/{id}`

---

## Verification Plan

1. **Build Verification:**
   - Execute `cd frontend; npm run build` after Task 3, Task 6, and at the end. Must exit 0 with zero TypeScript errors.
2. **Backend Integrity Verification:**
   - Execute `& "backend\.venv\Scripts\pytest.exe"` at the same three checkpoints. All 51 tests must pass.
3. **End-to-End Workflow Verification:**
   - Unauthenticated state: Scanner (clicks, drag-and-drop, programmatic triggers), Profile, and History prompt Auth Sheet.
   - Sheet accessibility: Closes via `✕`, backdrop click, Escape key; traps focus and restores focus to trigger.
   - Sign up / Sign in: Updates header with user email pill and Sign Out button.
   - Scan upload & SSE: `apiFetch` sends `Bearer <token>` for both POST upload and GET stream.
   - Sign out: Clears session, resets user state, clears drawers, and closes open drawers.
