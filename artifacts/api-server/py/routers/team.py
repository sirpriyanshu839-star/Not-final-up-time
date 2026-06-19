from fastapi import APIRouter
from db import get_pool

router = APIRouter()


@router.get("/team/members")
async def list_team_members():
    pool = get_pool()
    rows = await pool.fetch("SELECT * FROM team_members ORDER BY joined_at DESC")
    return [
        {
            "id": r["id"],
            "name": r["name"],
            "email": r["email"],
            "role": r["role"],
            "joinedAt": r["joined_at"].isoformat() if r["joined_at"] else None,
        }
        for r in rows
    ]
