# 01: Curation Schema, Audit Trail & Database Migration

**What to build:**
Database migration `supabase/migrations/002_curation.sql` adding `scan_frequency INT DEFAULT 0` to `ingredients`, and creating the `ingredient_curation_audit` table with foreign key constraints, indexes on `(ingredient_id, created_at)`, and RLS policies. Python data models and repository methods to write audit logs and update ingredient tiers with frequency increments.

**Blocked by:** None (can start immediately)

**Status:** closed

- [x] Migration script `002_curation.sql` created adding `scan_frequency` to `ingredients`
- [x] Table `ingredient_curation_audit` created with fields `(id, ingredient_id, curator_id, old_tier, new_tier, citation_url, notes, created_at)`
- [x] Database indexes created on `ingredient_curation_audit(ingredient_id)` and `ingredients(scan_frequency DESC)`
- [x] Automated tests verify audit creation and frequency counter increment
