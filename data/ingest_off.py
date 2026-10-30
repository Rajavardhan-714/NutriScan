"""
Open Food Facts Ingestion Pipeline for NutriScan
=================================================

Assumptions and Mapping Choices:
1. Column Mappings:
   - Barcode: 'code' (VARCHAR).
   - Ingredients Text: 'ingredients_text' (STRUCT(lang VARCHAR, text VARCHAR)[]).
     Extracted from English ('en') if present, otherwise 'main' or the first non-empty text.
     HTML tags (e.g. <span class="allergen">...</span>) are stripped.
   - Country Filter: 'countries_tags' (VARCHAR[]).
     Matched against lowercase 'en:<country>' (default: 'en:india').
   - Allergens: 'allergens_tags' (VARCHAR[]).
     Tags mapped to Major 9 allergens when an unambiguous match exists; otherwise NULL.
   - Animal-derived Indicator: 'ingredients_analysis_tags' (VARCHAR[]).
     Mapped to True if tagged 'en:non-vegan'/'en:non-vegetarian' or known animal source;
     False if tagged 'en:vegan'; otherwise NULL (no guess).
   - Sugar-related Indicator: 'ingredients_tags' (VARCHAR[]).
     Mapped to True if tagged with 'en:sugar', 'en:added-sugar', or common sugar taxonomy;
     otherwise NULL (no guess).
   - Severity Tier: 'tier' is strictly NULL for every row (PRD A3, A4: manual curation only).

2. Filtering and Sampling:
   - Filter: Optionally sold in a target country (countries_tags contains 'en:<country>').
     Pass --country "" to skip country filtering (useful with local extracts).
   - Limit: Configurable via --limit (default: 5000).
   - Test Set: 30 distinct products with non-empty ingredients text saved to data/test_set.csv
     using a fixed random seed (42) for reproducible F2/F3 OCR evaluation.
"""

import argparse
import csv
import hashlib
import os
import random
import re
import sys
from typing import Any, Dict, List, Optional, Set, Tuple

import duckdb

REMOTE_PARQUET_URL = (
    "https://huggingface.co/datasets/openfoodfacts/product-database/resolve/main/food.parquet?download=true"
)

# Major 9 allergen taxonomy mappings from Open Food Facts allergen tags
ALLERGEN_TAG_MAP = {
    "en:milk": "milk",
    "en:dairy": "milk",
    "en:eggs": "eggs",
    "en:fish": "fish",
    "en:crustaceans": "crustaceans",
    "en:tree-nuts": "tree nuts",
    "en:nuts": "tree nuts",
    "en:peanuts": "peanuts",
    "en:wheat": "wheat",
    "en:gluten": "wheat",
    "en:soybeans": "soy",
    "en:soy": "soy",
    "en:sesame-seeds": "sesame",
}


def clean_html(text: str) -> str:
    """Strips HTML markup and standardizes whitespace."""
    if not text:
        return ""
    clean = re.sub(r"<[^>]+>", "", text)
    return re.sub(r"\s+", " ", clean).strip()


def extract_best_ingredients_text(text_struct_list: Any) -> str:
    """Extracts clean English or primary ingredient text from the structured list."""
    if not text_struct_list or not isinstance(text_struct_list, list):
        return ""

    en_candidates = []
    main_candidates = []
    other_candidates = []

    for item in text_struct_list:
        if isinstance(item, dict):
            lang = item.get("lang", "")
            raw = item.get("text", "")
            cleaned = clean_html(raw)
            if not cleaned:
                continue
            if lang == "en":
                en_candidates.append(cleaned)
            elif lang == "main":
                main_candidates.append(cleaned)
            else:
                other_candidates.append(cleaned)

    if en_candidates:
        return en_candidates[0]
    if main_candidates:
        return main_candidates[0]
    if other_candidates:
        return other_candidates[0]
    return ""


def make_ingredient_id(canonical_name: str) -> str:
    """Generates a stable deterministic ID for an ingredient."""
    slug = re.sub(r"[^a-z0-9]+", "-", canonical_name.lower()).strip("-")
    short_hash = hashlib.sha256(canonical_name.encode("utf-8")).hexdigest()[:6]
    return f"ing-{slug[:30]}-{short_hash}"


def query_open_food_facts(
    country: str = "India",
    limit: int = 5000,
    parquet_path: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Queries Open Food Facts for products, optionally filtered by country."""
    source_url = parquet_path or REMOTE_PARQUET_URL

    con = duckdb.connect()

    # Build WHERE clause: country filter is optional (empty string = all countries)
    where_parts = ["ingredients_text IS NOT NULL"]
    if country.strip():
        country_tag = f"en:{country.strip().lower()}"
        where_parts.append(f"list_contains(countries_tags, '{country_tag}')")

    where_clause = " AND ".join(where_parts)

    query = f"""
        SELECT 
            code,
            ingredients_text,
            allergens_tags,
            ingredients_analysis_tags,
            ingredients_tags
        FROM read_parquet(?)
        WHERE {where_clause}
        LIMIT {limit}
    """

    results = con.execute(query, [source_url]).fetchall()

    products = []
    for row in results:
        code = row[0]
        text_struct = row[1]
        allergens = row[2] or []
        analysis = row[3] or []
        ing_tags = row[4] or []

        ing_text = extract_best_ingredients_text(text_struct)
        if not ing_text or len(ing_text) < 3:
            continue

        products.append({
            "code": str(code),
            "ingredients_text": ing_text,
            "allergens_tags": allergens,
            "ingredients_analysis_tags": analysis,
            "ingredients_tags": ing_tags,
        })

    return products


def process_ingredients_and_aliases(
    products: List[Dict[str, Any]],
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Extracts distinct ingredients and aliases following the PRD Section 7 Data Model."""
    ingredients_dict: Dict[str, Dict[str, Any]] = {}
    aliases_set: Set[Tuple[str, str]] = set()

    for prod in products:
        raw_text = prod["ingredients_text"]
        allergens = prod["allergens_tags"]
        analysis = prod["ingredients_analysis_tags"]
        ing_tags = prod["ingredients_tags"]

        # 1. Determine product-level indicators
        prod_allergen = None
        for tag in allergens:
            if tag in ALLERGEN_TAG_MAP:
                prod_allergen = ALLERGEN_TAG_MAP[tag]
                break

        prod_animal_derived = None
        if "en:non-vegan" in analysis or "en:non-vegetarian" in analysis:
            prod_animal_derived = True
        elif "en:vegan" in analysis:
            prod_animal_derived = False

        # 2. Extract canonical ingredients from ingredients_tags
        for tag in ing_tags:
            # tag is usually 'en:sugar', 'en:palm-oil', etc.
            name = re.sub(r"^[a-z]{2}:", "", tag).replace("-", " ").strip().lower()
            if not name or len(name) < 2:
                continue

            # Determine reliable sugar indicator
            sugar_related = None
            if "sugar" in name or "syrup" in name or "dextrose" in name or "fructose" in name:
                sugar_related = True
            elif tag in ("en:sugar", "en:added-sugar", "en:disaccharide"):
                sugar_related = True

            # Determine reliable animal derived indicator
            # Only set from known animal-derived names. Do NOT propagate product-level
            # non-vegan to all ingredients — a product is non-vegan because of ONE
            # animal ingredient, not because every ingredient is animal-derived.
            # Per user directive: "If an indicator is missing, store NULL, not a guess."
            animal_derived = None
            KNOWN_ANIMAL = {
                "gelatin", "gelatine", "carmine", "whey", "milkfat", "milk fat",
                "beef", "chicken", "pork", "lard", "tallow", "shellac", "casein",
                "lactose", "butter", "ghee", "cream", "egg", "eggs", "honey",
                "beeswax", "lanolin", "collagen", "anchovy", "anchovies",
                "milk", "whole milk", "skimmed milk", "milk powder",
            }
            if name in KNOWN_ANIMAL or any(a in name for a in ("milk", "egg", "cream", "butter", "whey", "gelatin")):
                animal_derived = True

            # Determine reliable allergen indicator
            # Sort by length descending so specific tags ('peanuts') match before substrings ('nuts')
            allergen_tag = None
            for a_tag, standard_allergen in sorted(ALLERGEN_TAG_MAP.items(), key=lambda x: len(x[0]), reverse=True):
                clean_tag = a_tag.replace("en:", "").replace("-", " ")
                if clean_tag == name or re.search(r"\b" + re.escape(clean_tag) + r"\b", name) or clean_tag in name:
                    allergen_tag = standard_allergen
                    break
            if not allergen_tag and prod_allergen and prod_allergen in name:
                allergen_tag = prod_allergen

            ing_id = make_ingredient_id(name)

            if ing_id not in ingredients_dict:
                ingredients_dict[ing_id] = {
                    "id": ing_id,
                    "canonical_name": name,
                    "tier": None,  # Always NULL per PRD A3, A4
                    "allergen_tag": allergen_tag,
                    "animal_derived": animal_derived,
                    "sugar_related": sugar_related,
                }
            else:
                # Fill indicators if previously missing
                if ingredients_dict[ing_id]["allergen_tag"] is None and allergen_tag:
                    ingredients_dict[ing_id]["allergen_tag"] = allergen_tag
                if ingredients_dict[ing_id]["animal_derived"] is None and animal_derived is not None:
                    ingredients_dict[ing_id]["animal_derived"] = animal_derived
                if ingredients_dict[ing_id]["sugar_related"] is None and sugar_related is not None:
                    ingredients_dict[ing_id]["sugar_related"] = sugar_related

            # Add canonical name as self-alias
            aliases_set.add((name, ing_id))

        # 3. Extract text-level aliases from ingredients_text tokens
        # Quality guards: max 60 chars, mostly alphabetic, no stop phrases
        STOP_PHRASES = {
            "and", "or", "contains", "may contain", "ingredients",
            "see", "for allergens", "bold", "packed", "factory",
            "contributes", "trivial", "amount", "adds", "contains up to",
        }
        tokens = re.split(r"[,;()]", raw_text)
        for tok in tokens:
            cleaned_tok = re.sub(r"[\d.%*'\"]+", "", tok).strip().lower()
            # Quality checks: length, alpha ratio, not a stop phrase
            if len(cleaned_tok) < 3 or len(cleaned_tok) > 60:
                continue
            alpha_chars = sum(c.isalpha() for c in cleaned_tok)
            if alpha_chars / len(cleaned_tok) < 0.6:
                continue
            if any(sp in cleaned_tok for sp in STOP_PHRASES):
                continue
            # Check if it matches any canonical ingredient
            for ing_id, ing_data in ingredients_dict.items():
                c_name = ing_data["canonical_name"]
                if cleaned_tok == c_name or (len(c_name) > 3 and c_name in cleaned_tok):
                    aliases_set.add((cleaned_tok, ing_id))
                    break

    ingredients_list = list(ingredients_dict.values())

    # Guarantee every alias string is strictly unique (primary key in ingredient_aliases table)
    # to prevent PostgreSQL 21000: 'ON CONFLICT DO UPDATE command cannot affect row a second time'
    aliases_map: Dict[str, str] = {}
    # 1. Register canonical self-aliases first with highest precedence
    for ing in ingredients_list:
        aliases_map[ing["canonical_name"]] = ing["id"]
    # 2. Register token aliases if not already claimed
    for alias, ing_id in sorted(aliases_set, key=lambda x: (len(x[0]), x[0])):
        if alias not in aliases_map:
            aliases_map[alias] = ing_id

    aliases_list = [{"alias": alias, "ingredient_id": ing_id} for alias, ing_id in sorted(aliases_map.items())]

    return ingredients_list, aliases_list


def create_test_set(products: List[Dict[str, Any]], count: int = 30, seed: int = 42) -> List[Dict[str, str]]:
    """Selects a reproducible random test set of products with non-empty ingredients_text."""
    random.seed(seed)
    candidates = [p for p in products if p.get("ingredients_text") and len(p["ingredients_text"].strip()) > 10]
    sampled = random.sample(candidates, min(count, len(candidates)))
    return [{"barcode": p["code"], "ingredients_text": p["ingredients_text"]} for p in sampled]


def write_test_set_csv(test_set: List[Dict[str, str]], filepath: str = "data/test_set.csv"):
    """Writes the test set to CSV format."""
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    with open(filepath, mode="w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["barcode", "ingredients_text"])
        writer.writeheader()
        writer.writerows(test_set)


def commit_to_supabase(ingredients: List[Dict[str, Any]], aliases: List[Dict[str, Any]]):
    """Writes ingredients and aliases to Supabase database."""
    supabase_url = os.environ.get("SUPABASE_URL")
    supabase_key = os.environ.get("SUPABASE_SERVICE_KEY")

    if not supabase_url or not supabase_key:
        # Check for .env in project root or current working directory
        for env_candidate in [".env", os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env")]:
            if os.path.exists(env_candidate):
                with open(env_candidate, "r", encoding="utf-8") as f:
                    for line in f:
                        line = line.strip()
                        if line and not line.startswith("#") and "=" in line:
                            k, v = line.split("=", 1)
                            os.environ.setdefault(k.strip(), v.strip().strip("'\""))
                break
        supabase_url = os.environ.get("SUPABASE_URL")
        supabase_key = os.environ.get("SUPABASE_SERVICE_KEY")

    if not supabase_url or not supabase_key:
        raise ValueError("SUPABASE_URL and SUPABASE_SERVICE_KEY must be set in environment variables or .env file.")

    # Pre-flight primary key uniqueness check to guarantee no PostgreSQL 21000 conflicts
    alias_keys = [a["alias"] for a in aliases]
    if len(alias_keys) != len(set(alias_keys)):
        from collections import Counter
        dups = [k for k, v in Counter(alias_keys).items() if v > 1]
        raise ValueError(f"Primary key conflict: {len(dups)} duplicate aliases found before commit: {dups[:5]}")

    ing_ids = [ing["id"] for ing in ingredients]
    if len(ing_ids) != len(set(ing_ids)):
        from collections import Counter
        dups = [k for k, v in Counter(ing_ids).items() if v > 1]
        raise ValueError(f"Primary key conflict: {len(dups)} duplicate ingredient ids found before commit: {dups[:5]}")

    from supabase import create_client

    client = create_client(supabase_url, supabase_key)

    print(f"Committing {len(ingredients)} ingredients to Supabase...")
    for i in range(0, len(ingredients), 500):
        batch = ingredients[i : i + 500]
        client.table("ingredients").upsert(batch).execute()

    print(f"Committing {len(aliases)} ingredient aliases to Supabase...")
    for i in range(0, len(aliases), 500):
        batch = aliases[i : i + 500]
        client.table("ingredient_aliases").upsert(batch).execute()

    print("Successfully committed to Supabase.")


def main():
    parser = argparse.ArgumentParser(description="Ingest Open Food Facts ingredients for NutriScan")
    parser.add_argument("--country", type=str, default="", help="Target country filter (empty = all countries)")
    parser.add_argument("--limit", type=int, default=5000, help="Maximum number of products to process (default: 5000)")
    parser.add_argument("--parquet", type=str, default=None, help="Local or custom Parquet file path")
    parser.add_argument("--commit", action="store_true", help="Commit to Supabase (default: dry-run only)")
    args = parser.parse_args()

    print("==================================================")
    print(" NutriScan: Open Food Facts Ingestion Pipeline")
    print("==================================================")
    print(f"Target Country: {args.country or '(all countries)'}")
    print(f"Row Cap Limit:  {args.limit}")
    print(f"Mode:           {'COMMIT TO SUPABASE' if args.commit else 'DRY-RUN (Safe mode, no DB writes)'}")
    print("--------------------------------------------------")

    print("1. Querying Open Food Facts dataset via DuckDB...")
    products = query_open_food_facts(country=args.country, limit=args.limit, parquet_path=args.parquet)
    country_label = args.country or 'all countries'
    print(f"   Found {len(products)} products from {country_label} with ingredients text.")

    if not products:
        print("No products matched criteria. Exiting.")
        sys.exit(1)

    print("2. Extracting ingredients and aliases...")
    ingredients, aliases = process_ingredients_and_aliases(products)

    print("3. Generating 30-product test set for OCR evaluation...")
    test_set = create_test_set(products, count=30, seed=42)
    test_set_path = os.path.join("data", "test_set.csv")
    write_test_set_csv(test_set, test_set_path)
    print(f"   Wrote {len(test_set)} test set rows to {test_set_path}.")

    print("--------------------------------------------------")
    print(" VERIFICATION & AUDIT REPORT:")
    print("--------------------------------------------------")
    print(f"&bull; Total Products Processed: {len(products)}")
    print(f"&bull; Total Unique Ingredients: {len(ingredients)}")
    print(f"&bull; Total Ingredient Aliases: {len(aliases)}")
    print(f"&bull; Total Test Set Products:  {len(test_set)}")

    # Audit invariant: No ingredient row must have a tier set
    non_null_tiers = [ing for ing in ingredients if ing["tier"] is not None]
    if non_null_tiers:
        print(f"FATAL AUDIT FAILURE: Found {len(non_null_tiers)} ingredients with non-NULL tier!")
        sys.exit(1)
    else:
        print("&bull; Tier Invariant Check: PASSED (100% of ingredient rows have tier=NULL).")

    # Audit invariant: Exactly 30 rows in test_set.csv with no empty text
    empty_test_rows = [p for p in test_set if not p["ingredients_text"] or not p["ingredients_text"].strip()]
    if len(test_set) == 30 and not empty_test_rows:
        print("&bull; Test Set Invariant Check: PASSED (Exactly 30 rows, 0 empty ingredients_text).")
    else:
        print(f"WARNING: Test set count = {len(test_set)}, empty rows = {len(empty_test_rows)}")

    # 10 Sample Rows display for dry-run
    print("\n--------------------------------------------------")
    print(" Sample Ingredients (first 10):")
    print("--------------------------------------------------")
    for ing in ingredients[:10]:
        print(
            f" - {ing['canonical_name']} | tier: {ing['tier']} | "
            f"allergen: {ing['allergen_tag']} | animal_derived: {ing['animal_derived']} | "
            f"sugar_related: {ing['sugar_related']}"
        )

    print("\n Sample Aliases (first 10):")
    print("--------------------------------------------------")
    for al in aliases[:10]:
        print(f" - \"{al['alias']}\" -> {al['ingredient_id']}")

    if args.commit:
        commit_to_supabase(ingredients, aliases)
    else:
        print("\n[DRY-RUN COMPLETE] No database writes occurred. Run with --commit to write to Supabase.")


if __name__ == "__main__":
    main()
