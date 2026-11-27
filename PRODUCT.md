# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Everyday grocery shoppers scanning packaged food ingredient labels in-store or at home, including shoppers managing dietary restrictions (FDA Major 9 allergens, diabetic/sugar-related sensitivity, or vegan diets).

## Product Purpose

NutriScan helps shoppers quickly evaluate packaged food ingredients by turning a photo of an ingredient list into a transparent 0–100 safety score, dietary/allergen alerts, and plain-English ingredient and product explanations.

## Positioning

- **Deterministic scoring, AI explanations:** Ingredient severity tiers (`Low`, `Moderate`, `High`) and user profile adjustments are scored deterministically by rules (`0`–`100`), never by an LLM. Gemini is used only for Vision OCR, one-time classification of unreviewed ingredients (persisted to the knowledge base), and plain-English explanations.
- **Zero-storage photo privacy:** Raw label image bytes are discarded immediately after OCR extraction and are never persisted.

## Operating Context

- Used on mobile viewports (`375px`) while shopping in-store as well as desktop (`1440px`) at home.
- Core flow: Home / Scanner (`/`) → real-time SSE 5-stage analysis → Results breakdown with editable ingredients & undo, plus optional Supabase-backed History and Dietary Profile drawers.
- Separate internal curation surface (`/curator`) for reviewing ingredient tiers.

## Capabilities and Constraints

- **Stack:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4 frontend; FastAPI + Supabase backend.
- **Dietary & Allergen Rules:** Supports FDA Major 9 allergens (Milk, Eggs, Fish, Crustaceans, Tree Nuts, Peanuts, Wheat, Soybeans, Sesame), Diabetic mode, and Vegan mode.
- **Database Schema:** PostgreSQL schemas in `supabase/migrations/` must match domain Pydantic models.

## Brand Commitments

- Preserve the approved **Stitch** brand palette (`Cream` `#F7FAF7`, `Sand` `#F3E9D2`, `Deep Teal` `#0B3B3C`, `Muted Teal` `#1E4A48`, `Tangerine` `#C7421D`, `Leaf` `#6BBF59`, `Honey Yellow` `#F2B134`), flat surface style, and no-emoji policy.

## Product Principles

1. **Deterministic & Transparent:** Scores must be reproducible from the ingredient list and dietary profile; explain *why* an ingredient was flagged.
2. **Privacy by Default:** Never store uploaded label photos.
3. **Fast, Forgiving Scanning:** Provide clear recovery paths for unreadable labels, oversized/invalid files, network drops, and expired sessions (preserving the pending photo).
4. **Accessible & Mobile-First:** Keep touch targets `>= 44px`, respect `prefers-reduced-motion`, and maintain WCAG AA readability.

## Accessibility & Inclusion

- WCAG 2.2 AA target: keyboard-accessible modals/drawers with focus trapping and Escape handling, visible focus rings, and `prefers-reduced-motion` support.
