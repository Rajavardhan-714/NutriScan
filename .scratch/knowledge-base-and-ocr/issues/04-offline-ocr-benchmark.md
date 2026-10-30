# 04: Offline OCR Recall Benchmark Harness

**What to build:**
An offline command-line test harness (`backend/tests/eval_ocr_recall.py`) that benchmarks Gemini Vision structured extraction against the 30-product test set (`data/test_set.csv`). Generates ground truth tokens using `parse_ingredient_hierarchy()`, runs extraction, and reports quantitative precision and recall, asserting compliance with the PRD Section 8 $\ge 90\%$ recall threshold.

**Blocked by:** 03-uncurated-tier-scoring.md

**Status:** closed

- [x] Evaluates all 30 products in `data/test_set.csv`
- [x] Uses deterministic parenthetical parser to produce ground truth token lists
- [x] Computes precision, recall, and F1 score with case-insensitive normalization
- [x] Fails/warns if recall drops below 90%
