-- NutriScan Migration 004: Personal Avoid List ("My Avoids")
-- Adds a user-configurable ingredient/additive watchlist and optional strict cap mode.
-- Zero-storage invariant preserved: no image bytes stored in database.
-- Structural validation: additive columns with defaults, existing rows remain valid.

ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS avoid_ingredients TEXT [] NOT NULL DEFAULT '{}';

ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS avoid_strict BOOLEAN NOT NULL DEFAULT FALSE;
