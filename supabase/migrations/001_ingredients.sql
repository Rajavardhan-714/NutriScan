-- NutriScan MVP Ingredients & Aliases Schema
-- Matches PRD Section 7 Data Model exactly

CREATE TABLE IF NOT EXISTS ingredients (
    id TEXT PRIMARY KEY,
    canonical_name TEXT NOT NULL,
    tier TEXT DEFAULT NULL, -- NULL until curated by team per PRD A3, A4
    allergen_tag TEXT DEFAULT NULL,
    animal_derived BOOLEAN DEFAULT NULL,
    sugar_related BOOLEAN DEFAULT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ingredient_aliases (
    alias TEXT PRIMARY KEY,
    ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for fast sub-50ms matching
CREATE INDEX IF NOT EXISTS idx_ingredients_canonical_name ON ingredients (LOWER(canonical_name));
CREATE INDEX IF NOT EXISTS idx_ingredient_aliases_alias ON ingredient_aliases (LOWER(alias));
CREATE INDEX IF NOT EXISTS idx_ingredient_aliases_ingredient_id ON ingredient_aliases (ingredient_id);
