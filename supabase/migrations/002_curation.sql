-- NutriScan Migration 002: Curation Audit Trail & Scan Frequency Tracking
-- Per ADR 0006 & Ticket 01

-- 1. Add scan_frequency counter to ingredients table
ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS scan_frequency INT DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_ingredients_scan_frequency ON ingredients (scan_frequency DESC);

-- 2. Create append-only curation audit trail table
CREATE TABLE IF NOT EXISTS ingredient_curation_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
    curator_id TEXT NOT NULL,
    old_tier TEXT DEFAULT NULL,
    new_tier TEXT NOT NULL,
    citation_url TEXT NOT NULL,
    notes TEXT DEFAULT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Indexes for fast audit queries and curation history
CREATE INDEX IF NOT EXISTS idx_curation_audit_ingredient ON ingredient_curation_audit (ingredient_id);
CREATE INDEX IF NOT EXISTS idx_curation_audit_created_at ON ingredient_curation_audit (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_curation_audit_curator ON ingredient_curation_audit (curator_id);
