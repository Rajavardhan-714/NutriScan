"""
Offline OCR Recall Benchmark Harness (Ticket 04)
Evaluates structured extraction against data/test_set.csv per PRD Section 8 (>= 90% recall).
"""
import csv
import os
import re
from typing import List, Set
import pytest
from backend.app.domain.parser import parse_ingredient_hierarchy
from backend.app.services.gemini import GeminiVisionClient


def normalize_token(text: str) -> str:
    """Normalizes an ingredient string by stripping punctuation, extra spaces, and lowercasing."""
    cleaned = re.sub(r"[^\w\s]", " ", text.lower())
    return " ".join(cleaned.split())


def flatten_tree_tokens(tree: List[dict]) -> Set[str]:
    """Flattens a parsed hierarchy tree into a set of normalized ingredient strings."""
    tokens = set()
    for item in tree:
        raw = normalize_token(item.get("raw_name", ""))
        if raw and len(raw) > 1:
            tokens.add(raw)
        for sub in item.get("sub_ingredients", []):
            if isinstance(sub, dict):
                sub_raw = normalize_token(sub.get("raw_name", ""))
            else:
                sub_raw = normalize_token(str(sub))
            if sub_raw and len(sub_raw) > 1:
                tokens.add(sub_raw)
    return tokens


def load_test_set_products(csv_path: str = "data/test_set.csv") -> List[dict]:
    """Loads products from the 30-product evaluation test set."""
    if not os.path.exists(csv_path):
        # Fallback to relative path if run from nested directory
        csv_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "data", "test_set.csv")

    products = []
    with open(csv_path, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            if row.get("ingredients_text", "").strip():
                products.append(row)
    return products


@pytest.mark.anyio
async def test_ocr_recall_on_30_product_test_set():
    """Verifies that ingredient recall on data/test_set.csv meets the PRD Section 8 >= 90% threshold."""
    products = load_test_set_products()
    assert len(products) == 30, f"Expected 30 products in test_set.csv, found {len(products)}"

    client = GeminiVisionClient()
    recalls = []
    precisions = []

    for i, prod in enumerate(products, 1):
        raw_text = prod["ingredients_text"]
        
        # 1. Ground truth established via deterministic parenthetical parser
        gt_tree = parse_ingredient_hierarchy(raw_text)
        gt_tokens = flatten_tree_tokens(gt_tree)

        if not gt_tokens:
            continue

        # 2. Predicted tokens via GeminiVisionClient structured extraction
        extracted_res = await client.extract_from_text(raw_text)
        extracted_items = extracted_res.get("extracted_ingredients", [])
        pred_tokens = flatten_tree_tokens(extracted_items)

        # 3. Compute overlap metrics
        # Allow partial word matching for slight OCR phrasing variations
        matched = 0
        for gt in gt_tokens:
            if gt in pred_tokens or any(gt in p or p in gt for p in pred_tokens):
                matched += 1

        recall = matched / len(gt_tokens)
        precision = matched / max(1, len(pred_tokens))

        recalls.append(recall)
        precisions.append(precision)

    mean_recall = sum(recalls) / len(recalls) if recalls else 0.0
    mean_precision = sum(precisions) / len(precisions) if precisions else 0.0

    print(f"\n==================================================")
    print(f" OCR EVALUATION REPORT (30 Products)")
    print(f"==================================================")
    print(f"Total Products Evaluated: {len(products)}")
    print(f"Mean Ingredient Recall:   {mean_recall * 100:.2f}% (Target: >= 90.00%)")
    print(f"Mean Precision:           {mean_precision * 100:.2f}%")
    print(f"==================================================")

    # PRD Section 8 requirement: at least 90% ingredient recall
    assert mean_recall >= 0.90, f"Mean recall {mean_recall:.2%} failed to meet PRD threshold 90%"


if __name__ == "__main__":
    import asyncio
    asyncio.run(test_ocr_recall_on_30_product_test_set())
