-- NutriScan Migration 005: Row-Level Security for Shared Knowledge Base & Curation Audit
-- Prevents public anon-key writes to curated ingredient tables or audit history.

-- 1. Ingredients: public read, service_role write only
ALTER TABLE ingredients ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read ingredients" ON ingredients;
CREATE POLICY "Public read ingredients"
    ON ingredients FOR SELECT
    USING (true);

-- 2. Ingredient Aliases: public read, service_role write only
ALTER TABLE ingredient_aliases ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read ingredient_aliases" ON ingredient_aliases;
CREATE POLICY "Public read ingredient_aliases"
    ON ingredient_aliases FOR SELECT
    USING (true);

-- 3. Curation Audit Trail: service_role only (no public/authenticated policies)
ALTER TABLE ingredient_curation_audit ENABLE ROW LEVEL SECURITY;
