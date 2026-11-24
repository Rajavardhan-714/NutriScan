---
name: "NutriScan"
description: "Warm, flat, light-only design system for NutriScan, a privacy-first food label safety scanner."
---

## Overview

NutriScan is a privacy-first food label safety scanner. Shoppers photograph an ingredient label and receive a deterministic 0–100 safety score alongside plain-language, per-ingredient severity ratings. The visual identity is warm, friendly, and honest: soft cream backgrounds, rounded sand panels, a deep teal ink anchor, and a single tangerine action accent.

- **Theme Polarity:** Light mode only. Do not generate a dark theme.
- **Surface Style:** Completely flat. No glassmorphism, no backdrop blur, no gradients, and no drop shadows beyond 1px hairline borders.
- **Clarity & Accessibility:** Plain-language labels for non-technical shoppers, tabular numerals for all scores and penalties, minimum `44px` tap targets, and `2px` Tangerine focus rings. Never communicate status through color alone—always pair color with an icon and a text label.

## Colors

The palette pairs warm paper neutrals (`Cream` `#FFF8EC` page background and `Sand` `#F3E9D2` cards, panels, drawers, and sheets) with high-contrast `Deep Teal` (`#0B3B3C`) for primary text, icons, and selected controls, and `Muted Teal` (`#1E4A48`) for secondary copy. `Tangerine` (`#E4572E`) is the single action accent for primary pill buttons, focus rings, alert left-borders, and High-severity indicators.

- **Borders:** `1px solid rgba(11, 59, 60, 0.08)` on cards, panels, and rows; `1px solid rgba(11, 59, 60, 0.20)` on outline controls and inputs; `4px` left Tangerine border on alert banners.
- **Scrims:** Deep Teal (`#0B3B3C`) at 45% opacity behind drawers, modals, and mobile bottom sheets.
- **Status Tiers:** `Leaf` (`#6BBF59`) for Low severity (`−2`), `Honey Yellow` (`#F2B134`) for Moderate severity (`−8`) and mid-range gauge arcs, and `Tangerine` (`#E4572E`) for High severity (`−20`) and allergen alerts.

```yaml
colors:
  cream: "#FFF8EC"
  sand: "#F3E9D2"
  deep-teal: "#0B3B3C"
  muted-teal: "#1E4A48"
  tangerine: "#E4572E"
  leaf: "#6BBF59"
  honey-yellow: "#F2B134"
  primary: "#0B3B3C"
  on-primary: "#FFF8EC"
  surface: "#F3E9D2"
  on-surface: "#0B3B3C"
  on-surface-variant: "#1E4A48"
  background: "#FFF8EC"
  on-background: "#0B3B3C"
  success: "#6BBF59"
  warning: "#F2B134"
  error: "#E4572E"
  on-error: "#1F1E1D"
```

## Typography

**Inter** (weights `400`, `500`, `600`, `700`) is used across all display, body, and label roles. Headings use tight negative tracking (`-0.035em` on section and drawer titles, `-0.025em` on card titles). All safety scores, ingredient penalties, and equation chips use `tabular-nums` so numbers align cleanly across states.

- **Iconography:** Inline SVG stroke icons (`1.6`–`1.8` stroke width, rounded caps and joins) in `Deep Teal` or `Tangerine`. Do not use Material Symbols or emoji as UI icons.

```yaml
typography:
  section-title:
    fontFamily: "Inter"
    fontSize: 55px
    fontWeight: 700
    lineHeight: 60px
    letterSpacing: -0.035em
  section-title-mobile:
    fontFamily: "Inter"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.035em
  card-title:
    fontFamily: "Inter"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.025em
  body-landing:
    fontFamily: "Inter"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  eyebrow:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.14em
  footer:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop layouts center within a `1120px` max-width container with `32px` horizontal padding; mobile layouts use `16px` horizontal padding at `375px`–`390px` width. The Results view pairs a sticky `390px` left score panel with a fluid right ingredient list (`max-w-[700px]`). Drawers use a `440px` right-hand panel on desktop and a rounded bottom sheet on mobile.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  2xl: 48px
```

## Elevation & Depth

NutriScan is intentionally flat. Depth and grouping come from alternating `Cream` (`#FFF8EC`) and `Sand` (`#F3E9D2`) surfaces separated by `1px` hairlines (`rgba(11, 59, 60, 0.08)` for containers, `rgba(11, 59, 60, 0.20)` for interactive controls). Drawers and modals sit above a flat `45%` Deep Teal scrim with zero drop shadows or backdrop blur.

## Shapes & Corners

Generous, friendly rounding contrasts with the crisp hairline borders: `28px` on outer cards, panels, and drawers; `16px`–`18px` on inner wells, input fields, and ingredient rows; and full pills (`9999px`) on all buttons, filter chips, status badges, and header controls.

```yaml
rounded:
  inner: 16px
  row: 18px
  card: 28px
  full: 9999px
```

## Motion

Transitions are minimal and purposeful (`150ms`–`200ms` ease-out) on color, opacity, and chevron rotation only. Avoid decorative bounce, pulsing dots, or layout-animating `transition-all`.

```yaml
motion:
  fast:
    duration: 150ms
    delay: 0ms
    timingFunction: "cubic-bezier(0.2, 0.8, 0.2, 1)"
  standard:
    duration: 220ms
    delay: 0ms
    timingFunction: "cubic-bezier(0.2, 0.8, 0.2, 1)"
```

## Do's and Don'ts

- **Do** use `Cream` (`#FFF8EC`), `Sand` (`#F3E9D2`), `Deep Teal` (`#0B3B3C`), `Muted Teal` (`#1E4A48`), and `Tangerine` (`#E4572E`) consistently across all surfaces and controls.
- **Do** keep all interactive tap targets at least `44px` tall (`48px` for primary pills and form inputs) with `2px` Tangerine focus rings.
- **Do** pair every severity or alert color with an icon and plain-language label.
- **Don't** add drop shadows, glassmorphism (`backdrop-blur`), gradients, or dark mode variants.
- **Don't** use generic Tailwind color classes (`bg-gray-100`, `text-slate-700`) or arbitrary hexes outside the defined tokens.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Alert** → `@components/alert.html`: `alert-info`
- **Badge** → `@components/badge.html`: `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html`: `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html`: `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html`: `input-field-text`, `input-field-icon`
- **Typography** → `@components/typography.html`: `typography-display`, `typography-body`, `typography-label`
