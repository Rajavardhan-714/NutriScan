# 03: Background Scan Frequency Tracking in Consumer Pipeline

**What to build:**
Asynchronous background incrementation of `ingredients.scan_frequency` during `ScanPipeline.stream_scan()`. When consumer labels match canonical ingredients, a non-blocking `asyncio` task updates their scan frequency counter in Supabase without introducing latency into the shopper's scan streaming experience.

**Blocked by:** 01-curation-schema-and-audit.md

**Status:** closed

- [x] `ScanPipeline` extracts matched canonical ingredient IDs during scoring
- [x] Fires background async task to increment `scan_frequency` in Supabase
- [x] Fail-safe isolation: database errors during frequency tracking are silently handled without breaking scan stream
- [x] Automated tests verify background task execution and resilience during simulated DB downtime
