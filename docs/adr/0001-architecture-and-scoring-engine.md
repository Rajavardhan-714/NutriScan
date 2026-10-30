# 1. Architecture and Deterministic Scoring Engine

Date: 2026-10-22

## Status

Accepted

## Context

NutriScan needs to provide fast, reliable, reproducible, and explainable safety analysis of food ingredient labels for users with varied dietary needs (allergies, diabetes, veganism). LLMs are non-deterministic and prone to hallucinating numerical metrics or inconsistent evaluations, whereas rules are 100% reproducible and testable.

## Decision

1. **Stack Selection**:
   - Frontend: Next.js (TypeScript, responsive 375px–1440px web client following Apple HIG principles).
   - Backend: FastAPI (Python async service for parsing, scoring rules, and SSE streaming).
   - Vision & Explanations: Google Gemini (OCR of label images and plain-language explanation of flagged ingredients under 40 words).
   - Database & Auth: Supabase (PostgreSQL for curated ingredients/aliases, profiles, scan history, and email auth).

2. **Scoring Philosophy**:
   - The safety score (0–100) is strictly computed by deterministic rules.
   - Base penalties: Low (-2), Moderate (-8), High (-20), Unknown (0).
   - Profile adjustments: Allergen matches cap score at 40; diabetic profile promotes sugar-related ingredients by 1 tier; vegan toggle adds 15 penalty to animal-derived ingredients.
   - The LLM only generates plain-language explanations; it never assigns or adjusts scores or tiers.

3. **Privacy & Image Retention**:
   - Uploaded label images are processed in-memory / discarded immediately after extraction; only extracted text and structured scan results are persisted.

## Consequences

- Test suites can verify scoring and tier logic with 100% determinism against test fixtures.
- Explanations remain decoupled from numerical risk calculation.
- Low server storage requirements and high user privacy adherence.
