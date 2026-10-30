"""
Stage 1: Download a raw Parquet extract from Open Food Facts.

Key insight: ANY WHERE clause on the remote file triggers a full scan
of 691K row groups. So we grab raw rows with NO filter, then filter
locally. DuckDB reads sequentially and stops at LIMIT.
"""
import duckdb
import os
import time

REMOTE_URL = (
    "https://huggingface.co/datasets/openfoodfacts/product-database"
    "/resolve/main/food.parquet?download=true"
)
LOCAL_PATH = os.path.join("data", "off_extract.parquet")

os.makedirs("data", exist_ok=True)
con = duckdb.connect()

# Phase 1: Grab first 100K rows with NO filter (fast sequential read)
print("Phase 1: Downloading first 100,000 raw rows (no filter)...")
t0 = time.time()

con.execute(f"""
    COPY (
        SELECT
            code,
            ingredients_text,
            countries_tags,
            allergens_tags,
            ingredients_analysis_tags,
            ingredients_tags
        FROM read_parquet('{REMOTE_URL}')
        LIMIT 100000
    ) TO '{LOCAL_PATH}' (FORMAT PARQUET, COMPRESSION ZSTD)
""")

elapsed = time.time() - t0
size_mb = os.path.getsize(LOCAL_PATH) / (1024 * 1024)
print(f"  Done in {elapsed:.1f}s. Saved {size_mb:.1f} MB to {LOCAL_PATH}")

# Phase 2: Count what we got
total = con.execute(f"SELECT count(*) FROM read_parquet('{LOCAL_PATH}')").fetchone()[0]
has_ing = con.execute(f"""
    SELECT count(*) FROM read_parquet('{LOCAL_PATH}')
    WHERE ingredients_text IS NOT NULL
""").fetchone()[0]
india = con.execute(f"""
    SELECT count(*) FROM read_parquet('{LOCAL_PATH}')
    WHERE list_contains(countries_tags, 'en:india')
    AND ingredients_text IS NOT NULL
""").fetchone()[0]

print(f"\nPhase 2: Local extract stats:")
print(f"  Total rows:              {total}")
print(f"  With ingredients_text:   {has_ing}")
print(f"  India + ingredients:     {india}")
print(f"\nExtract ready at {LOCAL_PATH}")
