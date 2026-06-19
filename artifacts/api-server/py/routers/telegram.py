"""
Telegram integration router.
- POST /api/telegram/connect-code  → generate one-time code, return bot deep-link
- GET  /api/telegram/status        → check connection status
- DELETE /api/telegram/disconnect  → remove integration
"""
from __future__ import annotations

import logging
import secrets
from datetime import datetime, timezone, timedelta

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from config import TELEGRAM_BOT_USERNAME
from db import get_pool

log = logging.getLogger("routers.telegram")
router = APIRouter()

CODE_TTL_MINUTES = 10


@router.post("/api/telegram/connect-code")
async def generate_connect_code(request: Request):
    pool = get_pool()
    connect_code = f"tg_{secrets.token_urlsafe(16)}"
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=CODE_TTL_MINUTES)

    await pool.execute("DELETE FROM telegram_integrations WHERE status = 'pending'")

    await pool.execute(
        """INSERT INTO telegram_integrations (user_identifier, connect_code, status, expires_at)
           VALUES ('default', $1, 'pending', $2)""",
        connect_code,
        expires_at,
    )

    bot_username = TELEGRAM_BOT_USERNAME or "Cortexuptime_bot"
    deep_link = f"https://t.me/{bot_username}?start={connect_code}"

    log.info(f"Generated Telegram connect code: {connect_code}")
    return {
        "connect_code": connect_code,
        "deep_link": deep_link,
        "bot_username": bot_username,
        "expires_in_minutes": CODE_TTL_MINUTES,
    }


@router.get("/api/telegram/status")
async def get_telegram_status():
    pool = get_pool()
    row = await pool.fetchrow(
        "SELECT id, chat_id, status, connected_at FROM telegram_integrations WHERE status = 'connected' ORDER BY connected_at DESC LIMIT 1"
    )
    if row:
        return {
            "connected": True,
            "chat_id": str(row["chat_id"]),
            "connected_at": row["connected_at"].isoformat() if row["connected_at"] else None,
        }
    return {"connected": False}


@router.delete("/api/telegram/disconnect")
async def disconnect_telegram():
    pool = get_pool()
    await pool.execute("DELETE FROM telegram_integrations WHERE status = 'connected'")
    log.info("Telegram integration disconnected")
    return {"ok": True, "message": "Telegram disconnected"}
