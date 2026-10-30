# 01: Startup Knowledge Base Sync & In-Memory Preload

**What to build:**
At FastAPI application startup, the backend preloads all canonical ingredients and aliases from Supabase into an in-memory lookup cache, with graceful fallback to local seed data if credentials are not configured or the database is unreachable. Exposes `knowledge_base.reload()` and `POST /api/admin/reload-knowledge-base` to allow on-demand synchronization with Supabase without server restarts.

**Blocked by:** None (can start immediately)

**Status:** closed

- [x] `KnowledgeBase.reload()` asynchronously loads ingredients and aliases from Supabase into memory
- [x] Application lifespan (`@asynccontextmanager`) in `backend/app/main.py` triggers `reload()` during startup
- [x] Fallback to local static seed data occurs transparently if Supabase is offline or credentials are missing
- [x] `POST /api/admin/reload-knowledge-base` triggers cache reload and returns 200 with refreshed item counts
