"""
Google OAuth 2.0 authentication router.
Flow:
  1. GET /api/auth/google → redirect to Google consent screen
  2. GET /api/auth/google/callback → exchange code, set session cookie
  3. GET /api/auth/me → return current user from cookie
  4. POST /api/auth/logout → clear session cookie
"""
from __future__ import annotations

import json
import logging
import urllib.parse
from typing import Optional

import httpx
from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired

from config import (
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    GOOGLE_REDIRECT_URI,
    SESSION_SECRET,
    ADMIN_EMAILS,
)
from db import get_pool

log = logging.getLogger("routers.auth")
router = APIRouter()

_signer = URLSafeTimedSerializer(SESSION_SECRET)
COOKIE_NAME = "uw_session"
COOKIE_MAX_AGE = 86400 * 7  # 7 days

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo"


def create_session_cookie(user_data: dict) -> str:
    return _signer.dumps(user_data)


def decode_session_cookie(token: str) -> Optional[dict]:
    try:
        return _signer.loads(token, max_age=COOKIE_MAX_AGE)
    except (BadSignature, SignatureExpired):
        return None


def get_current_user(request: Request) -> Optional[dict]:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        return None
    return decode_session_cookie(token)


def require_admin(request: Request) -> Optional[dict]:
    user = get_current_user(request)
    if not user:
        return None
    if ADMIN_EMAILS and user.get("email") not in ADMIN_EMAILS:
        return None
    return user


# ── routes ────────────────────────────────────────────────────────────────────

@router.get("/api/auth/google")
async def google_login(redirect_to: str = "/"):
    if not GOOGLE_CLIENT_ID:
        return JSONResponse({"error": "Google OAuth not configured"}, status_code=503)

    params = {
        "client_id": GOOGLE_CLIENT_ID,
        "redirect_uri": GOOGLE_REDIRECT_URI,
        "response_type": "code",
        "scope": "openid email profile",
        "access_type": "offline",
        "state": redirect_to,
        "prompt": "select_account",
    }
    url = f"{GOOGLE_AUTH_URL}?{urllib.parse.urlencode(params)}"
    return RedirectResponse(url)


@router.get("/api/auth/google/callback")
async def google_callback(request: Request, code: str = "", state: str = "/", error: str = ""):
    if error:
        return RedirectResponse(f"/?auth_error={error}")

    if not code:
        return JSONResponse({"error": "No code provided"}, status_code=400)

    async with httpx.AsyncClient() as client:
        token_resp = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": GOOGLE_CLIENT_ID,
                "client_secret": GOOGLE_CLIENT_SECRET,
                "redirect_uri": GOOGLE_REDIRECT_URI,
                "grant_type": "authorization_code",
            },
        )
        if token_resp.status_code != 200:
            log.error(f"Token exchange failed: {token_resp.text}")
            return RedirectResponse("/?auth_error=token_failed")

        token_data = token_resp.json()
        access_token = token_data.get("access_token")

        user_resp = await client.get(
            GOOGLE_USERINFO_URL,
            headers={"Authorization": f"Bearer {access_token}"},
        )
        if user_resp.status_code != 200:
            return RedirectResponse("/?auth_error=userinfo_failed")

        user_info = user_resp.json()

    email = user_info.get("email", "")
    name = user_info.get("name", "")
    avatar = user_info.get("picture", "")
    google_id = user_info.get("sub", "")
    email_verified = user_info.get("email_verified", False)

    pool = get_pool()
    await pool.execute(
        """INSERT INTO app_users (google_id, email, name, avatar, email_verified, last_seen_at)
           VALUES ($1, $2, $3, $4, $5, NOW())
           ON CONFLICT (email) DO UPDATE SET
             google_id = $1, name = $3, avatar = $4, email_verified = $5, last_seen_at = NOW()""",
        google_id, email, name, avatar, email_verified,
    )

    user_data = {
        "google_id": google_id,
        "email": email,
        "name": name,
        "avatar": avatar,
        "email_verified": email_verified,
        "is_admin": email in ADMIN_EMAILS,
    }

    session_token = create_session_cookie(user_data)
    redirect_url = state if state.startswith("/") else "/"
    response = RedirectResponse(redirect_url)
    response.set_cookie(
        key=COOKIE_NAME,
        value=session_token,
        max_age=COOKIE_MAX_AGE,
        httponly=True,
        samesite="lax",
        secure=True,
    )
    log.info(f"User logged in: {email} (admin={email in ADMIN_EMAILS})")
    return response


@router.get("/api/auth/me")
async def get_me(request: Request):
    user = get_current_user(request)
    if not user:
        return JSONResponse({"authenticated": False}, status_code=401)
    return {"authenticated": True, **user}


@router.post("/api/auth/logout")
async def logout(response: Response):
    response.delete_cookie(COOKIE_NAME)
    return {"ok": True}
