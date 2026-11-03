# DECISIONS.md — NutriScan Architecture Decision Log

## ADR-GSD-001: JWT Verification Strategy
**Date**: 2026-11-03
**Status**: Accepted
**Decision**: Verify Supabase JWT in FastAPI using `python-jose` + `SUPABASE_JWT_SECRET` (HS256). No separate auth service.
**Rationale**: Minimal new surface area; Supabase provides the JWT secret; keeps backend self-contained.

## ADR-GSD-002: Repository Pattern for Persistence
**Date**: 2026-11-03
**Status**: Accepted
**Decision**: Introduce `SupabaseScanRepository` and `SupabaseProfileRepository` as drop-in replacements for in-memory stores, using the same interface.
**Rationale**: Allows existing tests to keep using fakes/mocks; production code just swaps the implementation.

## ADR-GSD-003: In-Memory Store Retained for Image Bytes
**Date**: 2026-11-03
**Status**: Accepted
**Decision**: Keep `ScanStore` in-memory for the image byte transience stage; only completed scan data goes to Supabase.
**Rationale**: Zero-storage privacy invariant (A6) — images are never persisted anywhere, only held in RAM during OCR and discarded immediately.

