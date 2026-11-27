"""
Bulk-curation script for NutriScan ingredients.

Assigns tiers (High / Moderate / Low / Safe) to uncurated ingredients based
on name pattern matching.  Run with --dry-run first to see counts, then
re-run with --commit to write to Supabase.

Usage:
    python -m data.bulk_curate               # dry-run (default)
    python -m data.bulk_curate --commit      # write to Supabase
    python -m data.bulk_curate --commit --reset   # reset ALL tiers first, then re-curate
"""

import argparse
import os
import re
import sys
from collections import Counter
from typing import Optional

# ---------------------------------------------------------------------------
# Tier patterns — evaluated in priority order (HIGH first, then MODERATE, etc.)
# An ingredient matches the FIRST tier whose pattern fires.
# ---------------------------------------------------------------------------

TIER_RULES = [
    # (tier_string, compiled_regex)
    # ── HIGH ────────────────────────────────────────────────────────────────
    (
        "High",
        re.compile(
            r"""
            aspartame | acesulfame | saccharin | cyclamate |
            sodium.nitrite | sodium.nitrate | potassium.nitrate | nitrite | nitrate |
            \bBHA\b | \bBHT\b | \bTBHQ\b |
            tartrazine | sunset.yellow | allura.red | brilliant.blue |
            erythrosine | fast.green | quinoline.yellow |
            trans.fat | partially.hydrogenated | hydrogenated.vegetable |
            brominated.vegetable | propyl.gallate |
            potassium.bromate | azodicarbonamide |
            carmine | cochineal |
            high.fructose.corn.syrup | \bHFCS\b |
            monosodium.glutamate | \bMSG\b |
            sodium.benzoate | potassium.benzoate |
            calcium.propionate | sodium.propionate |
            polysorbate.80 | polysorbate.60 | polysorbate.20 |
            carrageenan | \bEDTA\b |
            artificial.color | artificial.flavou?r | artificial.sweetener |
            fd&c | d&c.red | d&c.yellow | d&c.blue |
            \be102\b | \be104\b | \be110\b | \be122\b | \be123\b | \be124\b |
            \be127\b | \be129\b | \be131\b | \be132\b | \be133\b | \be142\b |
            \be151\b | \be154\b | \be155\b |
            \be210\b | \be211\b | \be212\b | \be213\b |
            \be249\b | \be250\b | \be251\b | \be252\b |
            \be319\b | \be320\b | \be321\b | \be924\b |
            \be950\b | \be951\b | \be952\b | \be954\b
            """,
            re.IGNORECASE | re.VERBOSE,
        ),
    ),
    # ── MODERATE ────────────────────────────────────────────────────────────
    (
        "Moderate",
        re.compile(
            r"""
            \bsugar\b |
            maltodextrin | dextrose | glucose.syrup | fructose.syrup |
            corn.syrup | invert.sugar | invert.syrup |
            modified.starch | modified.corn.starch | modified.tapioca |
            sodium.phosphate | disodium.phosphate | trisodium.phosphate |
            sodium.aluminium | aluminium.sulphate |
            titanium.dioxide | silicon.dioxide |
            sulfite | sulphite | sulphur.dioxide | sulfur.dioxide |
            sodium.metabisulfite | potassium.metabisulfite |
            soy.protein.isolate | textured.vegetable.protein |
            enriched.flour | bleached.flour | refined.flour |
            vanillin | ethyl.vanillin |
            xylitol | sorbitol | maltitol | mannitol | erythritol | isomalt |
            sucralose | stevia | monk.fruit |
            sodium.caseinate | calcium.caseinate |
            mono.and.diglycerides | monoglyceride | diglyceride |
            lactic.acid | sodium.lactate |
            calcium.disodium | disodium.inosinate | disodium.guanylate |
            yeast.extract | autolyzed.yeast |
            hydrolyzed | hydrolysed |
            sweetened.with | non.nutritive.sweetener |
            \bflavouring\b | \bflavoring\b |
            \be150[a-d]?\b | \be171\b |
            \be220\b | \be221\b | \be222\b | \be223\b | \be224\b | \be226\b | \be227\b | \be228\b |
            \be338\b | \be339[a-z]*\b | \be340[a-z]*\b | \be341[a-z]*\b | \be343[a-z]*\b |
            \be407[a]?\b | \be433\b | \be435\b | \be436\b |
            \be450[a-z]*\b | \be451[a-z]*\b | \be452[a-z]*\b |
            \be471\b | \be472[a-f]?\b |
            \be620\b | \be621\b | \be622\b | \be627\b | \be631\b | \be635\b | \be955\b
            """,
            re.IGNORECASE | re.VERBOSE,
        ),
    ),
    # ── LOW ─────────────────────────────────────────────────────────────────
    (
        "Low",
        re.compile(
            r"""
            palm.oil | palm.kernel | fractionated.palm |
            vitamin | riboflavin | thiamine | niacin | folic.acid | biotin |
            mineral | calcium | magnesium | iron | zinc | selenium | chromium |
            citric.acid | ascorbic.acid | malic.acid | tartaric.acid | fumaric.acid |
            tocopherol | \be306\b | \be307\b | \be308\b | \be309\b |
            lecithin | sunflower.lecithin | soy.lecithin |
            pectin | agar | gelatin | gelatine | collagen |
            xanthan | guar.gum | locust.bean | carob.bean | cellulose.gum |
            rosemary.extract | green.tea.extract | grape.seed.extract |
            sodium.chloride | sea.salt | rock.salt |
            lemon.juice | lime.juice | vinegar | apple.cider.vinegar |
            baking.soda | baking.powder | cream.of.tartar |
            natural.flavor | natural.flavour | natural.colour | natural.color |
            beta.carotene | lycopene | curcumin | annatto |
            inulin | chicory | fructooligosaccharide | prebiotic |
            \be100[a-z]*\b | \be101[a-z]*\b | \be140[a-z]*\b | \be141[a-z]*\b |
            \be160[a-z]*\b | \be162\b | \be163\b |
            \be200\b | \be202\b | \be260\b | \be270\b | \be296\b | \be297\b |
            \be300\b | \be301\b | \be302\b | \be304\b | \be322[a-z]*\b |
            \be330\b | \be331[a-z]*\b | \be332[a-z]*\b | \be333[a-z]*\b | \be334\b |
            \be400\b | \be401\b | \be406\b | \be410\b | \be412\b | \be414\b | \be415\b |
            \be440[a-z]*\b | \be460[a-z]*\b | \be466\b |
            \be500[a-z]*\b | \be501[a-z]*\b | \be503[a-z]*\b |
            \be901\b | \be903\b | \be960[a-z]*\b
            """,
            re.IGNORECASE | re.VERBOSE,
        ),
    ),
    # ── WHOLE FOODS / BASIC INGREDIENTS (mapped to Low — lowest valid tier) ─
    (
        "Low",
        re.compile(
            r"""
            \bwater\b | \bsalt\b |
            whole.wheat | whole.grain | wholegrain | whole.oat |
            \bflour\b | wheat.flour | rice.flour | oat.flour | corn.flour |
            rolled.oat | oatmeal | \bbarley\b | \bquinoa\b | \bmillet\b |
            \bmilk\b | whole.milk | skim.milk | low.fat.milk | cream | butter |
            \begg\b | eggs | egg.white | egg.yolk |
            \bcheese\b | yogurt | yoghurt | curd | paneer | ghee |
            \brice\b | brown.rice | basmati |
            \bcorn\b | maize | \bsoy\b | \bsoya\b |
            \bpotato\b | sweet.potato | \btomato\b | \bonion\b | \bgarlic\b |
            \bspinach\b | \bcarrot\b | \bpea\b | \blentil\b | \bchickpea\b |
            \bchicken\b | \bbeef\b | \bpork\b | \bfish\b | \bsalmon\b | \btuna\b | \bshrimp\b |
            \balmond\b | \bcashew\b | \bwalnut\b | \bpeanut\b | \bpistachio\b |
            \boil\b | olive.oil | sunflower.oil | coconut.oil | sesame.oil |
            \bhoney\b | maple.syrup | \bcocoa\b | \bchocolate\b |
            \bvanilla\b | cinnamon | turmeric | cumin | coriander | cardamom |
            black.pepper | red.pepper | ginger | basil | oregano | thyme |
            \btea\b | \bcoffee\b | green.tea | black.tea |
            \bapple\b | \bbanana\b | \bmango\b | \bstrawberry\b | \bblueberry\b |
            orange.juice | apple.juice | tomato.juice |
            \bherb\b | \bherbs\b | \bspice\b | \bspices\b | \bspiced\b | \bcondiment\b |
            \bextract\b | vegetable.fat | vegetable.extract |
            bell.pepper | chile.pepper | chili.pepper | jalapeno | habanero | paprika | cayenne |
            camomile | chamomile | peppermint | spearmint | \bmint\b | linden | roselle | hibiscus |
            lavender | sage | parsley | dill | cilantro | chives | tarragon | marjoram |
            bay.leaf | lemongrass | fennel | fenugreek | mustard | nutmeg |
            clove | cloves | allspice | saffron | star.anise | caraway |
            sesame | chia | flax | hemp | sunflower | pumpkin | squash | zucchini |
            broccoli | cauliflower | cabbage | kale | lettuce | celery | cucumber | radish |
            beet | beetroot | turnip | mushroom | mushrooms | asparagus | artichoke |
            eggplant | aubergine | avocado | olive | olives |
            \bberry\b | berries | raspberry | blackberry | cranberry | cherry | cherries |
            peach | pear | plum | apricot | grape | grapes | raisin | raisins |
            fig | date | dates | coconut | pineapple | papaya | kiwi | watermelon | melon |
            lemon | lime | orange | grapefruit | tangerine | pomegranate |
            \bbean\b | beans | \bseed\b | seeds | \bnut\b | nuts |
            pecan | hazelnut | macadamia | brazil.nut | pine.nut | chestnut |
            \bmeat\b | turkey | duck | lamb | broth | stock | yeast | sourdough |
            molasses | agave | tapioca | arrowroot | cassava |
            buckwheat | sorghum | spelt | kamut | rye | bran | germ | starch |
            \bfruit\b | \bvegetable\b | \bvegetables\b | \bplant\b
            """,
            re.IGNORECASE | re.VERBOSE,
        ),
    ),
]


def classify(name: str) -> Optional[str]:
    """Return tier string for ingredient name, or None if no pattern matches."""
    for tier, pattern in TIER_RULES:
        if pattern.search(name):
            return tier
    return None


def load_env():
    """Load .env from project root."""
    env_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env")
    if os.path.exists(env_path):
        with open(env_path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    os.environ.setdefault(k.strip(), v.strip().strip("'\""))


def main():
    parser = argparse.ArgumentParser(description="Bulk-curate NutriScan ingredients by pattern matching")
    parser.add_argument("--commit", action="store_true", help="Write tier assignments to Supabase (default: dry-run)")
    parser.add_argument("--reset", action="store_true", help="Reset ALL existing tiers to NULL before re-curating (requires --commit)")
    parser.add_argument("--only-uncurated", action="store_true", default=True, help="Only update ingredients that currently have tier=NULL (default: True)")
    args = parser.parse_args()

    load_env()
    supabase_url = os.environ.get("SUPABASE_URL")
    supabase_key = os.environ.get("SUPABASE_SERVICE_KEY")

    if not supabase_url or not supabase_key:
        print("ERROR: SUPABASE_URL and SUPABASE_SERVICE_KEY must be set in .env")
        sys.exit(1)

    from supabase import create_client
    client = create_client(supabase_url, supabase_key)

    print("=" * 60)
    print(" NutriScan: Bulk Curation by Pattern")
    print("=" * 60)
    print(f" Mode: {'COMMIT TO SUPABASE' if args.commit else 'DRY-RUN (safe, no DB writes)'}")
    print(f" Reset existing tiers first: {args.reset}")
    print("-" * 60)

    # -- Optional reset -------------------------------------------------------
    if args.reset and args.commit:
        print("Resetting all tiers to NULL...")
        client.table("ingredients").update({"tier": None}).neq("id", "").execute()
        print("  Done — all tiers cleared.")

    # -- Fetch ingredients ----------------------------------------------------
    print("Fetching ingredients from Supabase...")
    all_ingredients = []
    page_size = 1000
    offset = 0
    while True:
        resp = (
            client.table("ingredients")
            .select("id, canonical_name, tier")
            .range(offset, offset + page_size - 1)
            .execute()
        )
        batch = resp.data
        all_ingredients.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size

    print(f"  Fetched {len(all_ingredients)} ingredients total.")

    # -- Classify -------------------------------------------------------------
    assignments: list[dict] = []
    tier_counter: Counter = Counter()
    skipped_already_curated = 0

    for ing in all_ingredients:
        current_tier = ing.get("tier")
        # Skip already-curated unless reset was done
        if current_tier is not None and not args.reset:
            skipped_already_curated += 1
            continue

        name = ing["canonical_name"]
        tier = classify(name)
        if tier:
            assignments.append({"id": ing["id"], "tier": tier})
            tier_counter[tier] += 1
        else:
            tier_counter["(no match — stays NULL)"] += 1

    print()
    print("Classification results:")
    print(f"  Skipped (already curated): {skipped_already_curated}")
    for tier_label in ["High", "Moderate", "Low", "(no match — stays NULL)"]:
        count = tier_counter.get(tier_label, 0)
        bar = "█" * (count // 50)
        print(f"  {tier_label:<30} {count:>6}  {bar}")
    print(f"  Total to update:           {len(assignments)}")

    if not assignments:
        print("\nNothing to do.")
        return

    if not args.commit:
        print("\n[DRY-RUN] No changes written. Re-run with --commit to apply.")
        return

    # -- Commit: group by tier, UPDATE (not upsert) in ID batches of 200 ----
    # Upsert would require canonical_name (NOT NULL). We only need to UPDATE
    # the tier column on existing rows.
    print(f"\nCommitting {len(assignments)} tier assignments to Supabase...")
    from collections import defaultdict
    by_tier: dict = defaultdict(list)
    for a in assignments:
        by_tier[a["tier"]].append(a["id"])

    batch_size = 200  # keep URL length safe for PostgREST in_ filter
    total_done = 0
    for tier_name, ids in by_tier.items():
        for i in range(0, len(ids), batch_size):
            id_batch = ids[i : i + batch_size]
            client.table("ingredients").update({"tier": tier_name}).in_("id", id_batch).execute()
            total_done += len(id_batch)
            print(f"  [{total_done}/{len(assignments)}] {tier_name}: {i + len(id_batch)}/{len(ids)}")

    print("\n✓ Bulk curation complete!")

    # -- Summary -------------------------------------------------------------
    print()
    print("Final tier breakdown committed:")
    for tier_label in ["High", "Moderate", "Low"]:
        count = tier_counter.get(tier_label, 0)
        print(f"  {tier_label:<10} {count}")


if __name__ == "__main__":
    main()
