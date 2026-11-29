"""
Batch-curate remaining Unreviewed (tier IS NULL) ingredients in Supabase using Gemini.

Each classified ingredient is saved directly to Supabase `ingredients` so that
every future scan reuses the exact same tier deterministically with zero extra
Gemini calls.

Usage:
    python -m data.gemini_curate --limit 200              # dry-run on 200 items
    python -m data.gemini_curate --limit 1000 --commit    # classify & save 1000 items
    python -m data.gemini_curate --commit                 # classify & save all unreviewed
"""

import argparse
import asyncio
import json
import os
import sys
from collections import Counter, defaultdict
from typing import Any, Dict, List

import httpx

from data.bulk_curate import load_env

GEMINI_MODELS = [
    "gemini-3.1-flash-lite-preview",
    "gemini-3-flash-preview",
    "gemini-2.5-flash",
]
GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"
VALID_TIERS = {"Low", "Moderate", "High"}


async def classify_batch(
    client: httpx.AsyncClient,
    api_key: str,
    batch: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Classify up to 40 ingredients in a single Gemini JSON call, with model fallback on 429/503/404."""
    names = [{"id": row["id"], "name": row["canonical_name"]} for row in batch]
    prompt = (
        "Classify each food ingredient below for a nutrition safety app.\n"
        "For each item, return an object with:\n"
        '- "id": exact id from input\n'
        '- "tier": "Low", "Moderate", "High", or null (use null ONLY if the string is garbage/truncated non-food noise)\n'
        '- "sugar_related": boolean\n'
        '- "animal_derived": boolean\n'
        '- "allergen_tag": one of "milk", "egg", "peanut", "tree nut", "soy", "wheat", "fish", "shellfish", "sesame", or null\n\n'
        "Rules:\n"
        "- Low: whole foods, herbs, spices, fruits, vegetables, grains, water, salt, vitamins, benign natural extracts.\n"
        "- Moderate: refined sugars, syrups, refined oils, starches, common emulsifiers/stabilizers/phosphates/sulfites.\n"
        "- High: artificial sweeteners (aspartame, acesulfame, saccharin), synthetic dyes, nitrites/nitrates, BHA/BHT/TBHQ, trans/hydrogenated fats.\n\n"
        f"Input JSON:\n{json.dumps(names)}"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "response_mime_type": "application/json",
            "thinkingConfig": {"thinkingBudget": 0},
        },
    }
    last_exc = None
    resp = None
    for model in GEMINI_MODELS:
        r = await client.post(f"{GEMINI_BASE_URL}/{model}:generateContent?key={api_key}", json=payload)
        if r.status_code in (429, 503, 404):
            last_exc = httpx.HTTPStatusError(f"HTTP {r.status_code} for {model}", request=r.request, response=r)
            continue
        r.raise_for_status()
        resp = r
        break
    if resp is None:
        if last_exc is not None:
            raise last_exc
        raise RuntimeError("No Gemini models available")
    data = resp.json()
    text = data["candidates"][0]["content"]["parts"][0]["text"]
    parsed = json.loads(text)
    if isinstance(parsed, dict) and "items" in parsed:
        parsed = parsed["items"]
    if not isinstance(parsed, list):
        return []
    return parsed


async def run(args: argparse.Namespace):
    load_env()
    supabase_url = os.environ.get("SUPABASE_URL")
    supabase_key = os.environ.get("SUPABASE_SERVICE_KEY")
    gemini_key = os.environ.get("GEMINI_API_KEY")

    if not supabase_url or not supabase_key:
        print("ERROR: SUPABASE_URL and SUPABASE_SERVICE_KEY must be set in .env")
        sys.exit(1)
    if not gemini_key:
        print("ERROR: GEMINI_API_KEY must be set in .env")
        sys.exit(1)

    from supabase import create_client

    sb = create_client(supabase_url, supabase_key)

    print("Fetching unreviewed (tier IS NULL) ingredients from Supabase...")
    rows: List[Dict[str, Any]] = []
    offset = 0
    page_size = 1000
    while True:
        resp = (
            sb.table("ingredients")
            .select("id, canonical_name")
            .is_("tier", "null")
            .range(offset, offset + page_size - 1)
            .execute()
        )
        batch = resp.data or []
        rows.extend(batch)
        if len(batch) < page_size or (args.limit and len(rows) >= args.limit):
            break
        offset += page_size

    if args.limit:
        rows = rows[: args.limit]

    print(f"Fetched {len(rows)} unreviewed ingredients.")
    if not rows:
        return

    batch_size = 40
    batches = [rows[i : i + batch_size] for i in range(0, len(rows), batch_size)]
    sem = asyncio.Semaphore(1)
    all_classified: List[Dict[str, Any]] = []
    all_classified_raw: List[Dict[str, Any]] = []  # includes null-tier noise rows
    tier_counts: Counter = Counter()

    async with httpx.AsyncClient(timeout=60.0) as http_client:
        async def _worker(idx: int, b: List[Dict[str, Any]]):
            async with sem:
                for attempt in range(5):
                    try:
                        res = await classify_batch(http_client, gemini_key, b)
                        if (idx + 1) % 5 == 0 or idx + 1 == len(batches):
                            print(f"  Batch {idx + 1}/{len(batches)} done")
                        await asyncio.sleep(5.0)
                        return res
                    except httpx.HTTPStatusError as exc:
                        if exc.response.status_code in (429, 503) and attempt < 4:
                            retry_after = exc.response.headers.get("Retry-After")
                            delay = float(retry_after) if retry_after and retry_after.isdigit() else 15.0 * (attempt + 1)
                            await asyncio.sleep(delay)
                            continue
                        print(f"  Batch {idx + 1} failed: HTTP {exc.response.status_code}")
                        return []
                    except Exception as exc:
                        print(f"  Batch {idx + 1} failed: {type(exc).__name__}: {exc}")
                        return []
                return []

        results = await asyncio.gather(*[_worker(i, b) for i, b in enumerate(batches)])
        for res in results:
            for item in res:
                tier = item.get("tier")
                all_classified_raw.append(item)
                if tier in VALID_TIERS:
                    all_classified.append(item)
                    tier_counts[tier] += 1
                else:
                    tier_counts["(skipped / null)"] += 1

    print("\nClassification summary:")
    for k in ["High", "Moderate", "Low", "(skipped / null)"]:
        print(f"  {k:<20} {tier_counts.get(k, 0)}")

    if not args.commit:
        print("\n[DRY-RUN] No changes written. Re-run with --commit to save to Supabase.")
        return

    print(f"\nSaving {len(all_classified)} classifications to Supabase...")
    # Group simple tier-only updates by tier for speed; update rows with flags individually
    simple_by_tier: Dict[str, List[str]] = defaultdict(list)
    flagged_rows: List[Dict[str, Any]] = []

    for item in all_classified:
        if item.get("sugar_related") or item.get("animal_derived") or item.get("allergen_tag"):
            flagged_rows.append(item)
        else:
            simple_by_tier[item["tier"]].append(item["id"])

    for tier_name, ids in simple_by_tier.items():
        for i in range(0, len(ids), 200):
            sb.table("ingredients").update({"tier": tier_name}).in_("id", ids[i : i + 200]).execute()

    # Flagged rows: batch-upsert 200 at a time (much faster than 1-by-1 updates)
    for i in range(0, len(flagged_rows), 200):
        chunk = flagged_rows[i : i + 200]
        upsert_payload = [
            {
                "id": item["id"],
                "tier": item["tier"],
                "sugar_related": bool(item.get("sugar_related")),
                "animal_derived": bool(item.get("animal_derived")),
                "allergen_tag": item.get("allergen_tag"),
            }
            for item in chunk
        ]
        sb.table("ingredients").upsert(upsert_payload, on_conflict="id").execute()
        saved_so_far = min(i + 200, len(flagged_rows))
        print(f"  Saved flagged {saved_so_far}/{len(flagged_rows)}")

    # Drain noise rows: Gemini returned null for these (garbage / truncated strings).
    # Set tier="Not in database" (penalty 0, same as UNCURATED) so they exit the
    # tier-IS-NULL queue and are never re-fetched.
    null_ids = [item["id"] for item in all_classified_raw if item.get("tier") is None]
    if null_ids:
        for i in range(0, len(null_ids), 200):
            sb.table("ingredients").update({"tier": "Not in database"}).in_(
                "id", null_ids[i : i + 200]
            ).execute()
        print(f"  Drained {len(null_ids)} noise rows → 'Not in database'")

    print("✓ Gemini batch curation saved to Supabase!")


def main():
    parser = argparse.ArgumentParser(description="Batch-curate unreviewed ingredients via Gemini")
    parser.add_argument("--limit", type=int, default=0, help="Max unreviewed ingredients to process (0 = all)")
    parser.add_argument("--commit", action="store_true", help="Write results to Supabase (default: dry-run)")
    args = parser.parse_args()
    asyncio.run(run(args))


if __name__ == "__main__":
    main()
