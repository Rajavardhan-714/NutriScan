-- NutriScan Migration 003: Auth, Dietary Profiles, and Persistent Scan History
-- Meets PRD Section 7 Data Model and ADR 0006 requirements
-- Zero-storage invariant: No image bytes stored in database
-- Structural validation: All tables IF NOT EXISTS, RLS enabled, auth.uid() isolation, indexes present
-- 1. Profiles Table
CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    allergies TEXT [] NOT NULL DEFAULT '{}',
    is_diabetic BOOLEAN NOT NULL DEFAULT FALSE,
    is_vegan BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- 2. Scans Table
CREATE TABLE IF NOT EXISTS scans (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status TEXT NOT NULL DEFAULT 'pending',
    raw_text TEXT,
    score INTEGER,
    mime_type TEXT NOT NULL DEFAULT 'image/jpeg'
);
-- 3. Scan Items Table
CREATE TABLE IF NOT EXISTS scan_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    raw_name TEXT NOT NULL,
    canonical_name TEXT NOT NULL,
    tier_applied TEXT NOT NULL,
    flags TEXT [] NOT NULL DEFAULT '{}',
    penalty INTEGER NOT NULL DEFAULT 0,
    allergen_tag TEXT,
    animal_derived BOOLEAN NOT NULL DEFAULT FALSE,
    sugar_related BOOLEAN NOT NULL DEFAULT FALSE,
    parent TEXT
);
-- 4. Scan Explanations Table
CREATE TABLE IF NOT EXISTS scan_explanations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
    canonical_name TEXT NOT NULL,
    explanation TEXT NOT NULL,
    tier TEXT NOT NULL
);
-- 5. Row-Level Security (RLS)
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own profile" ON profiles FOR ALL USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
ALTER TABLE scans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own scans" ON scans FOR ALL USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
ALTER TABLE scan_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users access own scan items" ON scan_items FOR ALL USING (
    scan_id IN (
        SELECT id
        FROM scans
        WHERE user_id = (SELECT auth.uid())
    )
) WITH CHECK (
    scan_id IN (
        SELECT id
        FROM scans
        WHERE user_id = (SELECT auth.uid())
    )
);
ALTER TABLE scan_explanations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users access own scan explanations" ON scan_explanations FOR ALL USING (
    scan_id IN (
        SELECT id
        FROM scans
        WHERE user_id = (SELECT auth.uid())
    )
) WITH CHECK (
    scan_id IN (
        SELECT id
        FROM scans
        WHERE user_id = (SELECT auth.uid())
    )
);
-- 6. Indexes
CREATE INDEX IF NOT EXISTS idx_scans_user_id ON scans (user_id);
CREATE INDEX IF NOT EXISTS idx_scans_created_at ON scans (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_scans_user_created ON scans (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_scan_items_scan_id ON scan_items (scan_id);
CREATE INDEX IF NOT EXISTS idx_scan_items_position ON scan_items (scan_id, position);
CREATE INDEX IF NOT EXISTS idx_scan_explanations_scan_id ON scan_explanations (scan_id);
CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON profiles (user_id);