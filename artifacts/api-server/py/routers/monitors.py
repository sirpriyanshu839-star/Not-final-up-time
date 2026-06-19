from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from db import get_pool
from monitoring.engine import engine

router = APIRouter()


# ── Pydantic schemas ──────────────────────────────────────────────────────────
ALLOWED_INTERVALS = {60, 300, 600, 1800, 3600}
MIN_INTERVAL_NORMAL = 300
MIN_INTERVAL_ABSOLUTE = 60
MAX_INTERVAL = 3600


def _validate_interval(interval: int, is_admin: bool = False) -> int:
    if interval < MIN_INTERVAL_ABSOLUTE:
        raise HTTPException(400, f"Minimum interval is {MIN_INTERVAL_ABSOLUTE} seconds")
    if interval > MAX_INTERVAL:
        raise HTTPException(400, f"Maximum interval is {MAX_INTERVAL} seconds (1 hour)")
    if not is_admin and interval < MIN_INTERVAL_NORMAL:
        raise HTTPException(
            403,
            f"Normal users cannot set intervals below {MIN_INTERVAL_NORMAL} seconds (5 minutes). "
            "Upgrade to Pro/Admin for 1-minute checks."
        )
    return interval


class CreateMonitorRequest(BaseModel):
    name: str
    type: str
    target: str
    port: Optional[int] = None
    interval: int = 300
    httpMethod: Optional[str] = None
    keyword: Optional[str] = None
    keywordExists: Optional[bool] = None
    customHeaders: Optional[str] = None
    requestBody: Optional[str] = None
    responseTimeThreshold: Optional[int] = None
    regions: Optional[str] = "us-east"


class UpdateMonitorRequest(BaseModel):
    name: Optional[str] = None
    type: Optional[str] = None
    target: Optional[str] = None
    port: Optional[int] = None
    interval: Optional[int] = None
    httpMethod: Optional[str] = None
    keyword: Optional[str] = None
    keywordExists: Optional[bool] = None
    customHeaders: Optional[str] = None
    requestBody: Optional[str] = None
    responseTimeThreshold: Optional[int] = None
    regions: Optional[str] = None


# ── helpers ───────────────────────────────────────────────────────────────────
def _serialize(row: dict) -> dict:
    out = dict(row)
    for key in ("created_at", "updated_at", "last_checked_at"):
        if out.get(key) and isinstance(out[key], datetime):
            out[key] = out[key].isoformat()
        elif out.get(key) is None:
            out[key] = None
    # camelCase keys for frontend compat
    return {
        "id": out["id"],
        "name": out["name"],
        "type": out["type"],
        "target": out["target"],
        "port": out.get("port"),
        "interval": out["interval"],
        "status": out["status"],
        "httpMethod": out.get("http_method"),
        "keyword": out.get("keyword"),
        "keywordExists": out.get("keyword_exists"),
        "customHeaders": out.get("custom_headers"),
        "requestBody": out.get("request_body"),
        "responseTimeThreshold": out.get("response_time_threshold"),
        "regions": out.get("regions"),
        "sslExpiresAt": out.get("ssl_expires_at"),
        "domainExpiresAt": out.get("domain_expires_at"),
        "lastCheckedAt": out["last_checked_at"].isoformat() if isinstance(out.get("last_checked_at"), datetime) else out.get("last_checked_at"),
        "lastResponseTime": out.get("last_response_time"),
        "uptime24h": out.get("uptime_24h"),
        "uptime7d": out.get("uptime_7d"),
        "uptime30d": out.get("uptime_30d"),
        "createdAt": out["created_at"].isoformat() if isinstance(out.get("created_at"), datetime) else out.get("created_at"),
        "updatedAt": out["updated_at"].isoformat() if isinstance(out.get("updated_at"), datetime) else out.get("updated_at"),
    }


# ── routes ────────────────────────────────────────────────────────────────────
@router.get("/monitors")
async def list_monitors():
    pool = get_pool()
    rows = await pool.fetch("SELECT * FROM monitors ORDER BY created_at DESC")
    return [_serialize(dict(r)) for r in rows]


@router.get("/monitors/summary")
async def monitors_summary():
    pool = get_pool()
    total = await pool.fetchval("SELECT COUNT(*) FROM monitors")
    up = await pool.fetchval("SELECT COUNT(*) FROM monitors WHERE status = 'up'")
    down = await pool.fetchval("SELECT COUNT(*) FROM monitors WHERE status = 'down'")
    paused = await pool.fetchval("SELECT COUNT(*) FROM monitors WHERE status = 'paused'")
    return {"total": total, "up": up, "down": down, "paused": paused}


@router.post("/monitors", status_code=201)
async def create_monitor(body: CreateMonitorRequest):
    pool = get_pool()
    validated_interval = _validate_interval(body.interval)
    row = await pool.fetchrow(
        """
        INSERT INTO monitors
          (name, type, target, port, interval, interval_seconds, status,
           http_method, keyword, keyword_exists,
           custom_headers, request_body, response_time_threshold, regions)
        VALUES ($1,$2,$3,$4,$5,$5,'pending',$6,$7,$8,$9,$10,$11,$12)
        RETURNING *
        """,
        body.name, body.type, body.target, body.port, validated_interval,
        body.httpMethod, body.keyword, body.keywordExists,
        body.customHeaders, body.requestBody, body.responseTimeThreshold,
        body.regions or "us-east",
    )
    if not row:
        raise HTTPException(status_code=500, detail="Insert failed")
    m = _serialize(dict(row))
    await engine.schedule_new(m["id"])
    return m


@router.get("/monitors/{monitor_id}")
async def get_monitor(monitor_id: int):
    pool = get_pool()
    row = await pool.fetchrow("SELECT * FROM monitors WHERE id = $1", monitor_id)
    if not row:
        raise HTTPException(status_code=404, detail="Monitor not found")
    return _serialize(dict(row))


@router.put("/monitors/{monitor_id}")
async def update_monitor(monitor_id: int, body: UpdateMonitorRequest):
    pool = get_pool()
    existing = await pool.fetchrow("SELECT * FROM monitors WHERE id = $1", monitor_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Monitor not found")

    updates: dict[str, Any] = {}
    field_map = {
        "name": "name",
        "type": "type",
        "target": "target",
        "port": "port",
        "interval": "interval",
        "httpMethod": "http_method",
        "keyword": "keyword",
        "keywordExists": "keyword_exists",
        "customHeaders": "custom_headers",
        "requestBody": "request_body",
        "responseTimeThreshold": "response_time_threshold",
        "regions": "regions",
    }
    body_dict = body.model_dump(exclude_unset=True)
    for pydantic_key, db_col in field_map.items():
        if pydantic_key in body_dict:
            updates[db_col] = body_dict[pydantic_key]

    if "interval" in updates:
        updates["interval"] = _validate_interval(updates["interval"])
        updates["interval_seconds"] = updates["interval"]

    if not updates:
        return _serialize(dict(existing))

    set_clauses = ", ".join(f"{col} = ${i+2}" for i, col in enumerate(updates))
    values = list(updates.values())
    row = await pool.fetchrow(
        f"UPDATE monitors SET {set_clauses}, updated_at = NOW() WHERE id = $1 RETURNING *",
        monitor_id, *values,
    )
    m = _serialize(dict(row))
    if m["status"] != "paused":
        await engine.schedule_new(monitor_id)
    return m


@router.delete("/monitors/{monitor_id}", status_code=204)
async def delete_monitor(monitor_id: int):
    pool = get_pool()
    await pool.execute("DELETE FROM monitors WHERE id = $1", monitor_id)
    engine.unschedule(monitor_id)


@router.post("/monitors/{monitor_id}/pause")
async def pause_monitor(monitor_id: int):
    pool = get_pool()
    row = await pool.fetchrow(
        "UPDATE monitors SET status = 'paused', updated_at = NOW() WHERE id = $1 RETURNING *",
        monitor_id,
    )
    if not row:
        raise HTTPException(status_code=404, detail="Monitor not found")
    engine.unschedule(monitor_id)
    return _serialize(dict(row))


@router.post("/monitors/{monitor_id}/resume")
async def resume_monitor(monitor_id: int):
    pool = get_pool()
    row = await pool.fetchrow(
        "UPDATE monitors SET status = 'pending', updated_at = NOW() WHERE id = $1 RETURNING *",
        monitor_id,
    )
    if not row:
        raise HTTPException(status_code=404, detail="Monitor not found")
    m = _serialize(dict(row))
    engine.schedule(monitor_id, m["interval"])
    return m


@router.get("/monitors/{monitor_id}/stats")
async def monitor_stats(monitor_id: int):
    pool = get_pool()

    async def uptime_for(hours: int) -> float:
        row = await pool.fetchrow(
            """
            SELECT
              COUNT(*) FILTER (WHERE status=1)::float / NULLIF(COUNT(*),0) * 100 AS pct
            FROM uptime_logs
            WHERE monitor_id=$1 AND checked_at >= NOW() - ($2 || ' hours')::INTERVAL
            """,
            monitor_id, str(hours),
        )
        return round(row["pct"], 2) if row and row["pct"] is not None else 100.0

    row = await pool.fetchrow(
        """
        SELECT
          COUNT(*) AS total,
          COUNT(*) FILTER (WHERE status=1) AS success,
          AVG(response_time) FILTER (WHERE response_time IS NOT NULL) AS avg_rt,
          MIN(response_time) FILTER (WHERE response_time IS NOT NULL) AS min_rt,
          MAX(response_time) FILTER (WHERE response_time IS NOT NULL) AS max_rt
        FROM uptime_logs
        WHERE monitor_id=$1 AND checked_at >= NOW() - INTERVAL '90 days'
        """,
        monitor_id,
    )

    u24, u7d, u30d, u90d = await asyncio.gather(
        uptime_for(24),
        uptime_for(24 * 7),
        uptime_for(24 * 30),
        uptime_for(24 * 90),
    )

    return {
        "monitorId": monitor_id,
        "uptime24h": u24,
        "uptime7d": u7d,
        "uptime30d": u30d,
        "uptime90d": u90d,
        "totalChecks": row["total"] if row else 0,
        "successChecks": row["success"] if row else 0,
        "avgResponseTime": int(row["avg_rt"]) if row and row["avg_rt"] else None,
        "minResponseTime": row["min_rt"] if row else None,
        "maxResponseTime": row["max_rt"] if row else None,
        "mtbf": None,
    }


import asyncio


@router.get("/monitors/{monitor_id}/logs")
async def monitor_logs(monitor_id: int):
    pool = get_pool()
    rows = await pool.fetch(
        """
        SELECT * FROM uptime_logs
        WHERE monitor_id=$1
        ORDER BY checked_at DESC LIMIT 100
        """,
        monitor_id,
    )
    return [
        {
            "id": r["id"],
            "monitorId": r["monitor_id"],
            "status": r["status"],
            "responseTime": r["response_time"],
            "httpStatusCode": r["http_status_code"],
            "region": r["region"],
            "isSlowResponse": r["is_slow_response"],
            "error": r["error"],
            "checkedAt": r["checked_at"].isoformat() if r["checked_at"] else None,
        }
        for r in rows
    ]


@router.get("/monitors/{monitor_id}/response-times")
async def monitor_response_times(monitor_id: int):
    pool = get_pool()
    rows = await pool.fetch(
        """
        SELECT checked_at, response_time, status FROM uptime_logs
        WHERE monitor_id=$1 AND checked_at >= NOW() - INTERVAL '1 hour'
        ORDER BY checked_at ASC
        """,
        monitor_id,
    )
    return [
        {
            "time": r["checked_at"].isoformat() if r["checked_at"] else None,
            "responseTime": r["response_time"],
            "status": r["status"],
        }
        for r in rows
    ]


@router.get("/monitors/{monitor_id}/incidents")
async def monitor_incidents(monitor_id: int):
    pool = get_pool()
    rows = await pool.fetch(
        """
        SELECT * FROM incidents
        WHERE monitor_id=$1
        ORDER BY started_at DESC LIMIT 20
        """,
        monitor_id,
    )
    return [
        {
            "id": r["id"],
            "monitorId": r["monitor_id"],
            "startedAt": r["started_at"].isoformat() if r["started_at"] else None,
            "resolvedAt": r["resolved_at"].isoformat() if r["resolved_at"] else None,
            "resolved": r["resolved"],
            "cause": r["cause"],
            "durationMinutes": (
                int((r["resolved_at"] - r["started_at"]).total_seconds() / 60)
                if r["resolved_at"] and r["started_at"]
                else None
            ),
        }
        for r in rows
    ]
