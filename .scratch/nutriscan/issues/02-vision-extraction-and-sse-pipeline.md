# 02: Vision Extraction Seam & SSE Streaming Pipeline Endpoint

**What to build:** The backend scan lifecycle API. Accepts an ingredient label image upload, extracts structured ingredient data using Google Gemini Vision, processes the image in memory without persistent image storage, and streams progressive results stage by stage via Server-Sent Events (SSE).

**Blocked by:** 01: Core Deterministic Scoring & Knowledge Base Matcher

**Status:** completed

- [x] `POST /api/scans` accepts JPG and PNG files up to 10 MB and rejects unsupported types or oversized payloads with clear HTTP errors.
- [x] Prompts Gemini Vision to return structured JSON (`raw_text` + structured ingredients array with unpacked sub-ingredients).
- [x] In-memory image processing strictly adheres to zero-storage privacy: raw image bytes are discarded immediately after Gemini extraction.
- [x] `GET /api/scans/{id}/stream` streams 5 sequential, typed Server-Sent Events: `ocr_extracted`, `ingredients_parsed`, `score_computed`, `explanation_generated`, and `completed`.
- [x] Generates plain-language explanations of 40 words or fewer via Gemini for each flagged ingredient without delegating scoring or tier assignment to the AI.
- [x] If extraction yields fewer than 2 ingredients, emits an explicit retake prompt event rather than calculating an invalid score.
