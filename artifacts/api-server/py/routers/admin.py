"""
Admin panel API routes.
All routes require:
  1. Valid Google session (email in ADMIN_EMAILS)
  2. ADMIN_ACCESS_KEY header or query param

Unauthorized users get 404 (not 403).
"""
from __future__ import annotations

import logging
from typing import Optional

from fastapi import APIRouter, Request, Header, Query
from fastapi.responses import JSONResponse

from config import ADMIN_ACCESS_KEY, ADMIN_EMAILS
from db import get_pool
from routers.auth import get_current_user

log = logging.getLogger("routers.admin")
router = APIRouter()


def check_admin_access(request: Request, access_key: Optional[str] = None) -> Optional[dict]:
    user = get_current_user(request)
    if not user:
        return None
    email = user.get("email", "")
    if ADMIN_EMAILS and email not in ADMIN_EMAILS:
        return None
    if ADMIN_ACCESS_KEY and access_key != ADMIN_ACCESS_KEY:
        return None
    return user


async def log_admin_action(admin_email: str, action: str, details: dict, ip: str = ""):
    pool = get_pool()
    import json
    await pool.execute(
        "INSERT INTO admin_audit_logs (admin_email, action, details, ip_address) VALUES ($1, $2, $3::jsonb, $4)",
        admin_email, action, json.dumps(details), ip,
    )


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else ""


# ── verify access ─────────────────────────────────────────────────────────────

@router.get("/api/admin/verify")
async def verify_admin_access(
    request: Request,
    access_key: Optional[str] = Query(default=None),
    x_admin_key: Optional[str] = Header(default=None),
):
    key = access_key or x_admin_key
    user = check_admin_access(request, key)
    if not user:
        return JSONResponse({"error": "Not found"}, status_code=404)

    await log_admin_action(
        user["email"], "admin_login", {"user_agent": request.headers.get("user-agent", "")},
        get_client_ip(request),
    )
    return {"ok": True, "user": user}


# ── overview ──────────────────────────────────────────────────────────────────

@router.get("/api/admin/overview")
async def admin_overview(
    request: Request,
    access_key: Optional[str] = Query(default=None),
    x_admin_key: Optional[str] = Header(default=None),
):
    key = access_key or x_admin_key
    if not check_admin_access(request, key):
        return JSONResponse({"error": "Not found"}, status_code=404)

    pool = get_pool()
    stats = await pool.fetchrow(
        """SELECT
           COUNT(*) FILTER (WHERE status = 'up') AS up_count,
           COUNT(*) FILTER (WHERE status = 'down') AS down_count,
           COUNT(*) FILTER (WHERE status = 'warning') AS warning_count,
           COUNT(*) FILTER (WHERE status = 'paused') AS paused_count,
           COUNT(*) AS total
           FROM monitors"""
    )
    logs_count = await pool.fetchval("SELECT COUNT(*) FROM uptime_logs")
    users_count = await pool.fetchval("SELECT COUNT(*) FROM app_users")
    incidents_open = await pool.fetchval("SELECT COUNT(*) FROM incidents WHERE resolved = FALSE")
    tg_connected = await pool.fetchval("SELECT COUNT(*) FROM telegram_integrations WHERE status = 'connected'")

    return {
        "monitors": dict(stats),
        "total_checks": logs_count,
        "users": users_count,
        "open_incidents": incidents_open,
        "telegram_connected": tg_connected,
    }


# ── monitors ──────────────────────────────────────────────────────────────────

@router.get("/api/admin/monitors")
async def admin_monitors(
    request: Request,
    access_key: Optional[str] = Query(default=None),
    x_admin_key: Optional[str] = Header(default=None),
):
    key = access_key or x_admin_key
    if not check_admin_access(request, key):
        return JSONResponse({"error": "Not found"}, status_code=404)

    pool = get_pool()
    rows = await pool.fetch(
        """SELECT id, name, type, target, status, interval, interval_seconds,
                  consecutive_failures, current_backoff_level, last_checked_at,
                  last_status_code, last_error, uptime_24h, next_check_at
           FROM monitors ORDER BY id"""
    )
    return {"monitors": [dict(r) for r in rows]}


# ── users ─────────────────────────────────────────────────────────────────────

@router.get("/api/admin/users")
async def admin_users(
    request: Request,
    access_key: Optional[str] = Query(default=None),
    x_admin_key: Optional[str] = Header(default=None),
):
    key = access_key or x_admin_key
    if not check_admin_access(request, key):
        return JSONResponse({"error": "Not found"}, status_code=404)

    pool = get_pool()
    rows = await pool.fetch(
        "SELECT id, email, name, avatar, email_verified, docs_access, created_at, last_seen_at FROM app_users ORDER BY created_at DESC"
    )
    return {"users": [dict(r) for r in rows]}


# ── audit logs ────────────────────────────────────────────────────────────────

@router.get("/api/admin/logs")
async def admin_logs(
    request: Request,
    access_key: Optional[str] = Query(default=None),
    x_admin_key: Optional[str] = Header(default=None),
    limit: int = Query(default=100, le=500),
):
    key = access_key or x_admin_key
    if not check_admin_access(request, key):
        return JSONResponse({"error": "Not found"}, status_code=404)

    pool = get_pool()
    rows = await pool.fetch(
        "SELECT id, admin_email, action, details, ip_address, created_at FROM admin_audit_logs ORDER BY created_at DESC LIMIT $1",
        limit,
    )
    return {"logs": [dict(r) for r in rows]}


# ── protection dashboard ──────────────────────────────────────────────────────

@router.get("/api/admin/protection")
async def admin_protection(
    request: Request,
    access_key: Optional[str] = Query(default=None),
    x_admin_key: Optional[str] = Header(default=None),
):
    key = access_key or x_admin_key
    if not check_admin_access(request, key):
        return JSONResponse({"error": "Not found"}, status_code=404)

    pool = get_pool()

    slow_mode = await pool.fetch(
        "SELECT id, name, target, consecutive_failures, current_backoff_level FROM monitors WHERE current_backoff_level > 0 ORDER BY current_backoff_level DESC"
    )
    rate_limited = await pool.fetch(
        "SELECT id, name, target, last_status_code, consecutive_failures FROM monitors WHERE last_status_code IN (429, 403)"
    )
    top_domains_raw = await pool.fetch(
        """SELECT target, COUNT(*) as check_count FROM uptime_logs ul
           JOIN monitors m ON m.id = ul.monitor_id
           GROUP BY target ORDER BY check_count DESC LIMIT 10"""
    )

    return {
        "slow_mode_monitors": [dict(r) for r in slow_mode],
        "rate_limited_monitors": [dict(r) for r in rate_limited],
        "top_checked_domains": [dict(r) for r in top_domains_raw],
    }


# ── system health ─────────────────────────────────────────────────────────────

@router.get("/api/admin/system")
async def admin_system(
    request: Request,
    access_key: Optional[str] = Query(default=None),
    x_admin_key: Optional[str] = Header(default=None),
):
    key = access_key or x_admin_key
    if not check_admin_access(request, key):
        return JSONResponse({"error": "Not found"}, status_code=404)

    import platform, os, sys
    pool = get_pool()

    db_ok = False
    try:
        await pool.fetchval("SELECT 1")
        db_ok = True
    except Exception:
        pass

    from config import TELEGRAM_BOT_TOKEN, GOOGLE_CLIENT_ID
    from monitoring.telegram_bot import _bot_initialized

    return {
        "python_version": sys.version,
        "platform": platform.platform(),
        "database": "ok" if db_ok else "error",
        "telegram_bot": "active" if _bot_initialized else "disabled",
        "google_oauth": "configured" if GOOGLE_CLIENT_ID else "not configured",
        "admin_emails_count": len(ADMIN_EMAILS),
    }
