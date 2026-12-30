import asyncio
import os
from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Load .env before importing routers so services (e.g. GeminiVisionClient) see API keys
_env_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".env")
if os.path.exists(_env_path):
    with open(_env_path, "r", encoding="utf-8") as _f:
        for _line in _f:
            _line = _line.strip()
            if _line and not _line.startswith("#") and "=" in _line:
                _k, _v = _line.split("=", 1)
                os.environ.setdefault(_k.strip(), _v.strip().strip("'\""))

from backend.app.api.scans import router as scans_router, gemini_client as scans_gemini_client
from backend.app.api.profile import router as profile_router
from backend.app.api.curation import router as curation_router, verify_admin_key
from backend.app.api.auth import router as auth_router
from backend.app.api.compare import router as compare_router
from backend.app.domain.knowledge_base import default_knowledge_base


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Preload knowledge base from Supabase in background so startup/healthcheck is instant
    reload_task = asyncio.create_task(default_knowledge_base.reload())
    try:
        yield
    finally:
        if not reload_task.done():
            reload_task.cancel()
        await scans_gemini_client.aclose()


app = FastAPI(
    title="NutriScan API",
    description="Deterministic ingredient label analysis and safety scoring engine",
    version="0.1.0",
    lifespan=lifespan,
)

_default_origins = [
    "https://nutri-scan-xi7.vercel.app",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
_env_origins = os.environ.get("ALLOWED_ORIGINS", "").strip()
ALLOWED_ORIGINS = [o.strip() for o in _env_origins.split(",") if o.strip()] if _env_origins else _default_origins

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(scans_router)
app.include_router(profile_router)
app.include_router(curation_router)
app.include_router(auth_router)
app.include_router(compare_router)


@app.get("/health")
def health():
    return {"status": "ok", "app": "NutriScan API"}


@app.post("/api/admin/reload-knowledge-base")
async def reload_knowledge_base(_: str = Depends(verify_admin_key)):
    """Administrative endpoint to refresh in-memory knowledge base from Supabase."""
    count = await default_knowledge_base.reload()
    return {
        "status": "ok",
        "ingredients_count": count,
        "aliases_count": len(default_knowledge_base._alias_map),
    }
