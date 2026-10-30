# 04: Next.js Nutritionist Curation Portal (/curator)

**What to build:**
A dedicated, responsive, keyboard-friendly Next.js triage page at `/curator`. Allows nutritionists to enter their Curator Token, view the prioritized queue of uncurated ingredients with full alias context, input regulatory citation links, and assign tiers using 1-click buttons or keyboard shortcuts (1 for Low, 2 for Moderate, 3 for High). Automatically advances to the next item upon submission, retaining form state if an error occurs.

**Blocked by:** 02-admin-curation-api-and-hot-reload.md

**Status:** closed

- [x] `/curator` route with Curator Token authentication dialog and session storage persistence
- [x] Triage card displaying canonical ingredient name, category, scan frequency, and existing aliases
- [x] Citation URL input with URL validation and optional clinical rationale notes field
- [x] 1-click tier buttons and keyboard shortcuts (1=Low, 2=Moderate, 3=High) with smooth auto-progression
- [x] Form state retention and error feedback on failed submissions
- [x] Mobile and desktop responsive layouts complying with WCAG 2.1 AA accessibility standards
