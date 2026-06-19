from fastapi import APIRouter
from db import get_pool

router = APIRouter()


@router.get("/integrations")
async def list_integrations():
    pool = get_pool()
    rows = await pool.fetch("SELECT * FROM integrations ORDER BY id")
    return [
        {
            "id": r["id"],
            "name": r["name"],
            "type": r["type"],
            "description": r["description"],
            "isAvailable": r["is_available"],
            "isConnected": r["is_connected"],
            "config": r["config"],
        }
        for r in rows
    ]
