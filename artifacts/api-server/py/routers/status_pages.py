from __future__ import annotations

import json
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from db import get_pool

router = APIRouter()


class CreateStatusPageRequest(BaseModel):
    name: str
    slug: str
    description: Optional[str] = None
    isPublic: bool = True
    monitorIds: list[int] = []


def _serialize_page(row: dict) -> dict:
    monitor_ids = row.get("monitor_ids", "[]")
    if isinstance(monitor_ids, str):
        try:
            monitor_ids = json.loads(monitor_ids)
        except Exception:
            monitor_ids = []
    return {
        "id": row["id"],
        "name": row["name"],
        "slug": row["slug"],
        "description": row.get("description"),
        "isPublic": row.get("is_public", True),
        "monitorIds": monitor_ids,
        "createdAt": row["created_at"].isoformat() if isinstance(row.get("created_at"), datetime) else row.get("created_at"),
    }


@router.get("/status-pages")
async def list_status_pages():
    pool = get_pool()
    rows = await pool.fetch("SELECT * FROM status_pages ORDER BY created_at DESC")
    return [_serialize_page(dict(r)) for r in rows]


@router.post("/status-pages", status_code=201)
async def create_status_page(body: CreateStatusPageRequest):
    pool = get_pool()
    try:
        row = await pool.fetchrow(
            """
            INSERT INTO status_pages (name, slug, description, is_public, monitor_ids)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING *
            """,
            body.name,
            body.slug,
            body.description,
            body.isPublic,
            json.dumps(body.monitorIds),
        )
        return _serialize_page(dict(row))
    except Exception as e:
        if "unique" in str(e).lower():
            raise HTTPException(status_code=400, detail="Slug already taken")
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/status-pages/{page_id}")
async def get_status_page(page_id: int):
    pool = get_pool()
    row = await pool.fetchrow("SELECT * FROM status_pages WHERE id = $1", page_id)
    if not row:
        raise HTTPException(status_code=404, detail="Status page not found")
    return _serialize_page(dict(row))


@router.delete("/status-pages/{page_id}", status_code=204)
async def delete_status_page(page_id: int):
    pool = get_pool()
    await pool.execute("DELETE FROM status_pages WHERE id = $1", page_id)


@router.get("/status/{slug}")
async def public_status(slug: str):
    pool = get_pool()
    page = await pool.fetchrow("SELECT * FROM status_pages WHERE slug = $1", slug)
    if not page:
        raise HTTPException(status_code=404, detail="Status page not found")

    monitor_ids_raw = page["monitor_ids"] or "[]"
    if isinstance(monitor_ids_raw, str):
        try:
            monitor_ids = json.loads(monitor_ids_raw)
        except Exception:
            monitor_ids = []
    else:
        monitor_ids = list(monitor_ids_raw)

    if monitor_ids:
        monitors = await pool.fetch(
            "SELECT * FROM monitors WHERE id = ANY($1::int[])", monitor_ids
        )
    else:
        monitors = await pool.fetch("SELECT * FROM monitors")

    monitor_data = []
    for m in monitors:
        uptime_row = await pool.fetchrow(
            """
            SELECT
              COUNT(*) FILTER (WHERE status=1 AND checked_at >= NOW() - INTERVAL '24 hours')::float
                / NULLIF(COUNT(*) FILTER (WHERE checked_at >= NOW() - INTERVAL '24 hours'), 0) * 100 AS u24,
              COUNT(*) FILTER (WHERE status=1 AND checked_at >= NOW() - INTERVAL '7 days')::float
                / NULLIF(COUNT(*) FILTER (WHERE checked_at >= NOW() - INTERVAL '7 days'), 0) * 100 AS u7d
            FROM uptime_logs WHERE monitor_id = $1
            """,
            m["id"],
        )
        u24 = round(uptime_row["u24"], 2) if uptime_row and uptime_row["u24"] is not None else 100.0
        u7d = round(uptime_row["u7d"], 2) if uptime_row and uptime_row["u7d"] is not None else 100.0
        monitor_data.append({
            "name": m["name"],
            "status": m["status"],
            "uptime24h": u24,
            "uptime7d": u7d,
            "lastResponseTime": m["last_response_time"],
        })

    has_down = any(m["status"] == "down" for m in monitors)
    has_partial = any(d["uptime24h"] < 99 for d in monitor_data)
    overall = "major_outage" if has_down else "partial_outage" if has_partial else "operational"

    return {
        "name": page["name"],
        "slug": page["slug"],
        "description": page.get("description"),
        "overallStatus": overall,
        "monitors": monitor_data,
    }
