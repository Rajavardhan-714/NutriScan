---
impeccable: design-schema 1
product: NutriScan
platform: web
updated: 2026-11-27
---

# NutriScan Design System

> **Ground truth for every pixel.** This file is the single source of design intent for the NutriScan product. Components, tokens, and decisions are sourced from `frontend/src/app/globals.css` (Tailwind v4 `@theme`), the Stitch visual authority files in `docs/ui-loop/`, and `PRODUCT.md`.

---

## 1. Brand Voice

NutriScan speaks like a knowledgeable friend — clear, calm, and honest. It never sensationalises ingredient risk. It never invents testimonials, pricing, or health claims. It earns trust through transparency: every score is explained, every flagged ingredient is named, every piece of evidence is surfaced.

**Tone in copy:**
- **Confident, not alarming** — "Contains peanuts" not "DANGER: Peanuts detected"
- **Actionable, not academic** — short sentences, concrete facts
- **Inclusive** — dietary modes are described without moral judgment

---

## 2. Colour Palette

All brand colours live in `frontend/src/app/globals.css` as `@theme` custom properties. Use Tailwind token classes (`bg-cream`, `text-deep-teal`, etc.) — never raw hex in component files.

| Token | Hex | Tailwind class | WCAG on cream | Role |
|---|---|---|---|---|
| Cream | `#FFF8EC` | `bg-cream` / `text-cream` | — | Page background, primary surface |
| Sand | `#F3E9D2` | `bg-sand` | — | Card backgrounds, elevated surfaces |
| Deep Teal | `#0B3B3C` | `text-deep-teal` / `bg-deep-teal` | 11.67:1 ✓ AAA | Primary text, navigation, headings |
| Muted Teal | `#1E4A48` | `text-muted-teal` / `bg-muted-teal` | ~9.4:1 ✓ AAA | Secondary text, captions, metadata |
| Tangerine | `#C7421D` | `text-tangerine` / `bg-tangerine` | 4.71:1 ✓ AA (cream on `#C7421D`) | CTAs, primary actions, highlights |
| Leaf | `#6BBF59` | `text-leaf` / `bg-leaf` | — | Safe / pass indicators |
| Honey Yellow | `#F2B134` | `text-honey-yellow` / `bg-honey-yellow` | — | Moderate / caution indicators |

> [!IMPORTANT]
> Tangerine (`#C7421D`) must **never** appear as text on `bg-deep-teal` — contrast is only 2.5:1 (fails WCAG AA). Use `text-honey-yellow` on teal backgrounds for warm accent text.

> [!NOTE]
> `::selection` uses `rgba(199,66,29,0.18)` — a tinted but legible Tangerine tint.

---

## 3. Typography

All three roles use **Inter** (system fallback: `-apple-system, BlinkMacSystemFont, sans-serif`). The design system differentiates roles through size, weight, and spacing — not by switching typefaces.

| Role | Token | Typical size | Weight | Use |
|---|---|---|---|---|
| Display | `font-display` | 28–40px | 700 (Bold) | Hero headings, card titles, scores |
| Body | `font-body` | 15–16px | 400 | Paragraphs, descriptions, labels |
| Label | `font-label` | 12–16px | 600 (SemiBold) | Buttons, badges, metadata chips |

**Type scale rules:**
- Minimum adjacent heading step: **1.25×** (h3 → h2 → h1)
- Body copy: `text-wrap: pretty` applied globally to prevent stragglers
- Minimum body size: **13px** (ingredient metadata), **15px** preferred

---

## 4. Spacing & Radius

Corner radii define the depth hierarchy — larger containers get larger radii.

| Token | Value | Tailwind class | Use |
|---|---|---|---|
| `--radius-inner` | 16px | `rounded-inner` | Inner containers, inline chips, icon wells |
| `--radius-row` | 18px | `rounded-row` | List rows, pill-shaped items |
| `--radius-card` | 28px | `rounded-card` | Primary cards, drawers, sheets |
| `--radius-full` | 9999px | `rounded-full` | Buttons, avatar circles, status pills |

**Spacing rhythm:** 4px base unit. Standard gap between sections: `gap-6` (24px). Card padding: `p-6` (24px) mobile, `p-8` (32px) desktop.

---

## 5. Interaction & Motion

All transitions use **exponential ease-out** (`cubic-bezier(0.16, 1, 0.3, 1)`) — objects decelerate naturally, like physical items settling into place.

| Class | Duration | Easing | Use |
|---|---|---|---|
| `.spring-transition` | 200ms | expo-out | General element transitions |
| `.apple-button` | 150ms | expo-out | Button hover / focus |
| `.apple-button:active` | — | — | Scale to 0.97 on press |
| `.animate-spring-in` | 220ms | expo-out | Entrance animation (slide up + fade in) |

> [!IMPORTANT]
> `@media (prefers-reduced-motion: reduce)` zeroes all animation/transition durations globally. Never use `!important` overrides that bypass this.

**Touch targets:** Minimum `44px` height/width for all interactive elements.

---

## 6. Component Patterns

### Cards
- **Never nest cards.** Use spacing, typography, and dividers to create hierarchy within a single `bg-sand` card surface.
- Exception: The Results page uses a `bg-cream border` inner section *inside* a `bg-sand` card — this is an intentional design choice to visually separate the allergen detail panel. It is documented here and suppressed in the detector for `dev-preview` (fixture display only).

### Buttons
Two button variants:

| Variant | Classes | Use |
|---|---|---|
| Primary | `bg-tangerine text-cream rounded-full font-label font-semibold min-h-[48px] px-7` | Main CTA (Scan, Save) |
| Secondary | `bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal rounded-full font-label font-semibold min-h-[44px] px-6` | Cancel, secondary actions |

### Status Indicators
- **Safe/Pass:** `bg-leaf/20 border border-leaf text-deep-teal`
- **Caution/Moderate:** `bg-honey-yellow/20 text-deep-teal`
- **Alert/High:** `bg-tangerine/15 text-tangerine`

### No-emoji Policy
All iconography uses inline SVG. Emojis are strictly prohibited in UI copy.

### Pulsing Dot
The `animate-pulse` dot on the SSE scanning progress indicator is intentional. It is the only pulsing element and communicates live server-sent events, not a generic status animation.

---

## 7. Surface & Layout

**Page background:** `bg-cream` (`#FFF8EC`) — warm cream (restored from `#F7FAF7`; Deep Teal `#0B3B3C` on `#FFF8EC` is 11.67:1, Cream `#FFF8EC` on Tangerine `#C7421D` is 4.71:1).  
**Card surface:** `bg-sand` (`#F3E9D2`) — warm natural card.  
**Inner well:** `bg-cream` with `border border-[rgba(11,59,60,0.08)]` — subtle inset for inner content panels.

**Viewport breakpoints (Tailwind defaults):**
- Mobile: `< 768px` — primary target (375px viewport, in-store use)
- Desktop: `≥ 1024px` — home/results layout expands to two-column

**Navigation:** No persistent nav rail. Single-screen flow with contextual back navigation. Auth and history accessed via slide-up drawers (`AuthSheet`, `HistoryDrawer`).

---

## 8. Accessibility Floor

| Requirement | Implementation |
|---|---|
| WCAG 2.2 AA contrast | All text/bg pairs meet 4.5:1 (body), 3:1 (large/bold) |
| Reduced motion | Global `@media (prefers-reduced-motion: reduce)` zeroes all durations |
| Touch targets | `min-h-[44px]` on all buttons and interactive rows |
| Focus rings | `focus-visible:ring-2 focus-visible:ring-tangerine` on all interactive elements |
| Keyboard modals | Focus trapped; `Escape` dismisses drawers and sheets |
| Caret | `caret-color: var(--color-tangerine)` for visible form input carets |
| Selection | Custom `::selection` tint for branded text selection experience |
