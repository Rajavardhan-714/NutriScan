# 04: Dietary Profile Management & Allergen Personalization

**What to build:** Dietary profile persistence and scan personalization endpoints. Allows users to save allergy preferences from the Major 9 taxonomy, toggle diabetic and vegan preferences, and automatically score incoming scans against their dietary profile.

**Blocked by:** 01: Core Deterministic Scoring & Knowledge Base Matcher

**Status:** completed

- [x] `GET /api/profile` and `PUT /api/profile` endpoints allow reading and saving dietary preferences.
- [x] Supports multi-select of FDA Major 9 allergens: Milk, Eggs, Fish, Crustaceans, Tree Nuts, Peanuts, Wheat, Soybeans, Sesame.
- [x] Supports independent boolean toggles for `is_diabetic` and `is_vegan`.
- [x] Connects profile settings to the scoring pipeline so scans associated with the authenticated user apply personalized rules (allergen cap at 40, sugar tier elevation, vegan +15 penalty).
- [x] Tests verify that saving a profile alters subsequent scan scores and allergen alert triggers with 100% test case pass rate.
