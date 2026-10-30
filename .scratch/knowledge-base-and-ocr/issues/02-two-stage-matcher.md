# 02: Two-Stage Matcher (Exact Hash & Word-Boundary RegEx)

**What to build:**
Fast, collision-free ingredient text matching in `KnowledgeBase.find_ingredient(name)`. Stage 1 performs a sub-millisecond $O(1)$ lowercase hash lookup on trimmed input. Stage 2 performs a whole-word boundary lookup (`\b<alias>\b`) sorted longest-first to prevent substring collisions (e.g. preventing "nuts" from matching inside "peanuts"). Returns canonical ingredient ID, uncurated tier, allergen tag, animal-derived indicator, and sugar indicator.

**Blocked by:** 01-startup-knowledge-base-sync.md

**Status:** closed

- [x] Stage 1 exact match succeeds for verbatim canonical names and alias strings
- [x] Stage 2 word-boundary regex matches descriptive ingredients (e.g. "pure cane sugar" -> sugar)
- [x] Substring collisions are prevented: "peanuts" matches peanuts, not tree nuts
- [x] Metadata fields (allergen_tag, animal_derived, sugar_related, tier) are correctly returned
