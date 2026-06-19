"""
UptimeWatch API — Python FastAPI backend v2
  - Google OAuth session support
  - Telegram bot (polling, starts with server)
  - Admin panel at /api/admin/*
  - Private docs at /private-docs
  - Respectful monitoring engine with jitter + backoff
"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.docs import get_redoc_html, get_swagger_ui_html
from fastapi.openapi.utils import get_openapi
from fastapi.responses import JSONResponse, HTMLResponse

from config import (
    PORT,
    TELEGRAM_BOT_TOKEN,
    DOCS_ACCESS_KEY,
    DOCS_ALLOWED_EMAILS,
    ADMIN_EMAILS,
    GOOGLE_CLIENT_ID,
)
from db import init_db, close_db
from monitoring.engine import engine
from monitoring.telegram_bot import init_telegram_bot
from routers import monitors, status_pages, integrations, team
from routers.auth import router as auth_router, get_current_user
from routers.telegram import router as telegram_router
from routers.admin import router as admin_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)-8s %(name)s: %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    log.info("=" * 60)
    log.info("UptimeWatch API starting up (Python / FastAPI v2)")
    log.info("=" * 60)

    # Check DB
    try:
        await init_db()
        log.info("✅ Database connected")
    except Exception as exc:
        log.error(f"❌ Database error: {exc}")
        log.error("   Hint: make sure DATABASE_URL is set. Run: pnpm db:push")
        raise

    # Start monitoring engine
    await engine.start()
    log.info("✅ Monitoring engine started")

    # Start Telegram bot (optional)
    if TELEGRAM_BOT_TOKEN:
        await init_telegram_bot(TELEGRAM_BOT_TOKEN)
    else:
        log.warning("⚠️  Telegram bot disabled: TELEGRAM_BOT_TOKEN missing")

    # Log config status
    if not GOOGLE_CLIENT_ID:
        log.warning("⚠️  Google OAuth not configured: GOOGLE_CLIENT_ID missing")
    if not ADMIN_EMAILS:
        log.warning("⚠️  ADMIN_EMAILS not set — admin panel requires email allowlist")

    log.info(f"✅ Server ready on port {PORT}")
    yield
    log.info("Shutting down…")
    await engine.stop()
    await close_db()


# Create app with docs disabled (we serve private docs ourselves)
app = FastAPI(
    title="UptimeWatch API",
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Public API routes
app.include_router(monitors.router,     prefix="/api")
app.include_router(status_pages.router, prefix="/api")
app.include_router(integrations.router, prefix="/api")
app.include_router(team.router,         prefix="/api")

# Auth routes (Google OAuth)
app.include_router(auth_router)

# Telegram API routes
app.include_router(telegram_router)

# Admin API routes
app.include_router(admin_router)


@app.get("/api/healthz")
async def healthz():
    return {"status": "ok", "version": "2.0"}


# ── Private docs (protected) ──────────────────────────────────────────────────

def _check_docs_access(request: Request) -> bool:
    key = request.query_params.get("key") or request.headers.get("x-docs-key")
    if DOCS_ACCESS_KEY and key == DOCS_ACCESS_KEY:
        return True
    user = get_current_user(request)
    if user:
        email = user.get("email", "")
        if email in ADMIN_EMAILS:
            return True
        if email in DOCS_ALLOWED_EMAILS:
            return True
    return False


@app.get("/private-docs", response_class=HTMLResponse, include_in_schema=False)
async def private_docs(request: Request):
    if not _check_docs_access(request):
        from fastapi.responses import Response
        return Response(status_code=404)
    return get_swagger_ui_html(
        openapi_url="/private-openapi.json",
        title="UptimeWatch — Private API Docs",
    )


@app.get("/private-redoc", response_class=HTMLResponse, include_in_schema=False)
async def private_redoc(request: Request):
    if not _check_docs_access(request):
        from fastapi.responses import Response
        return Response(status_code=404)
    return get_redoc_html(
        openapi_url="/private-openapi.json",
        title="UptimeWatch — Private API Docs (ReDoc)",
    )


@app.get("/private-openapi.json", include_in_schema=False)
async def private_openapi(request: Request):
    if not _check_docs_access(request):
        from fastapi.responses import Response
        return Response(status_code=404)
    return get_openapi(
        title=app.title,
        version="2.0.0",
        routes=app.routes,
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=PORT,
        reload=False,
        log_config=None,
    )
