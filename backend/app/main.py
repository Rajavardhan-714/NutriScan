from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.api.scans import router as scans_router
from backend.app.api.profile import router as profile_router

app = FastAPI(
    title="NutriScan API",
    description="Deterministic ingredient label analysis and safety scoring engine",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(scans_router)
app.include_router(profile_router)


@app.get("/health")
def health():
    return {"status": "ok", "app": "NutriScan API"}
