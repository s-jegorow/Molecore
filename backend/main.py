import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from database import SessionLocal
from routers import calendar, clip, demo, export, files, notion_import, pages, preferences
from uploads import UPLOAD_DIR, UploadStaticFiles

logging.basicConfig(level=logging.INFO)

DEMO_ENABLED = os.getenv("DEMO_ENABLED", "").lower() == "true"

MCP_ENABLED = bool(os.getenv("MCP_SERVER_URL"))
if MCP_ENABLED:
    import mcp_server


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if DEMO_ENABLED:
        db = SessionLocal()
        try:
            demo.seed_demo_pages(db)
        finally:
            db.close()

    if MCP_ENABLED:
        async with mcp_server.mcp.session_manager.run():
            yield
    else:
        yield


app = FastAPI(title="Molecore API", lifespan=lifespan)

_cors_origin = os.getenv("CORS_ORIGINS", "http://localhost")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[_cors_origin],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

UPLOAD_DIR.mkdir(exist_ok=True)
app.mount("/uploads", UploadStaticFiles(directory=str(UPLOAD_DIR)), name="uploads")


@app.get("/api/health")
def health_check():
    return {"status": "healthy"}


@app.get("/api/config")
def get_config():
    return {"demo_enabled": DEMO_ENABLED}


app.include_router(pages.router)
app.include_router(files.router)
app.include_router(preferences.router)
app.include_router(calendar.router)
app.include_router(notion_import.router)
app.include_router(export.router)
app.include_router(clip.router)
if DEMO_ENABLED:
    app.include_router(demo.router)

# has to stay last, otherwise the mcp mount swallows the api routes
if MCP_ENABLED:
    app.mount("/", mcp_server.create_app())
