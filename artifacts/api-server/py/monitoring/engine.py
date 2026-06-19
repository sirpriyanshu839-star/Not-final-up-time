"""
UptimeWatch Monitoring Engine v2
- asyncio dispatcher loop (no APScheduler dependency)
- Jitter: ±30 seconds per check
- Warning state: 1-2 consecutive failures
- DOWN state: 3+ consecutive failures
- Backoff: 10+ failures → 30min, 20+ → 60min
- 429/403 response → immediate 30min backoff
- Deduplication: same domain+method within 30s window
- Recovery: 2 consecutive successes → normal interval
"""
from __future__ import annotations

import asyncio
import json
import logging
import random
import time
from datetime import datetime, timezone, timedelta
from typing import Optional
from urllib.parse import urlparse

from db import get_pool
from monitoring.checks import (
    CheckResult,
    check_http,
    check_ping,
    check_port,
    check_udp,
    get_ssl_expiry,
)

log = logging.getLogger("monitoring.engine")

# ── constants ─────────────────────────────────────────────────────────────────
JITTER_MAX = 30          # seconds ± jitter
MIN_INTERVAL = 60        # absolute minimum
MAX_INTERVAL = 3600      # absolute maximum

FAILURES_FOR_WARNING = 1
FAILURES_FOR_DOWN = 3
SUCCESSES_FOR_RECOVERY = 2

BACKOFF_SLOW_THRESHOLD = 10   # failures before 30min checks
BACKOFF_DEEP_THRESHOLD = 20   # failures before 60min checks
BACKOFF_SLOW_INTERVAL = 1800  # 30 min
BACKOFF_DEEP_INTERVAL = 3600  # 60 min
BACKOFF_429_INTERVAL = 1800   # 30 min for 429/403

DEDUP_WINDOW = 30  # seconds

SERVICE_PORTS = {
    21: "FTP", 22: "SSH", 23: "Telnet", 25: "SMTP", 53: "DNS",
    80: "HTTP", 110: "POP3", 143: "IMAP", 443: "HTTPS", 465: "SMTPS",
    587: "SMTP TLS", 993: "IMAPS", 995: "POP3S", 1433: "MSSQL",
    3306: "MySQL", 3389: "RDP", 5173: "Vite Dev Server",
    5432: "PostgreSQL", 5672: "RabbitMQ", 6379: "Redis",
    8080: "HTTP Alt", 8443: "HTTPS Alt", 9200: "Elasticsearch",
    27017: "MongoDB",
}

BOT_USER_AGENT = "UptimeWatchBot/1.0 (+https://yourdomain.in/bot)"


class MonitoringEngine:
    def __init__(self) -> None:
        self._task: Optional[asyncio.Task] = None
        self._running = False
        self._dedup_cache: dict[str, tuple[float, CheckResult]] = {}
        self._active_checks: set[int] = set()

    # ── lifecycle ─────────────────────────────────────────────────────────────
    async def start(self) -> None:
        if self._running:
            return
        self._running = True
        await self._run_db_migrations()
        await self._init_schedules()
        self._task = asyncio.create_task(self._dispatcher_loop())
        log.info("MonitoringEngine v2 started (asyncio dispatcher + jitter + backoff)")

    async def stop(self) -> None:
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        log.info("MonitoringEngine stopped")

    # ── public API ────────────────────────────────────────────────────────────
    async def schedule_new(self, monitor_id: int) -> None:
        """Schedule a newly-created/resumed monitor for immediate check."""
        pool = get_pool()
        await pool.execute(
            "UPDATE monitors SET next_check_at = NOW() WHERE id = $1", monitor_id
        )

    async def unschedule(self, monitor_id: int) -> None:
        """Stop future checks for a paused/deleted monitor."""
        pool = get_pool()
        await pool.execute(
            "UPDATE monitors SET next_check_at = NULL WHERE id = $1", monitor_id
        )

    # backward-compat shims used by old routers
    def schedule(self, monitor_id: int, interval_s: int) -> None:
        asyncio.create_task(self.schedule_new(monitor_id))

    def unschedule_sync(self, monitor_id: int) -> None:
        asyncio.create_task(self.unschedule(monitor_id))

    # ── DB migrations ─────────────────────────────────────────────────────────
    async def _run_db_migrations(self) -> None:
        pool = get_pool()
        stmts = [
            "ALTER TABLE monitors ADD COLUMN IF NOT EXISTS consecutive_failures INTEGER DEFAULT 0",
            "ALTER TABLE monitors ADD COLUMN IF NOT EXISTS consecutive_successes INTEGER DEFAULT 0",
            "ALTER TABLE monitors ADD COLUMN IF NOT EXISTS current_backoff_level INTEGER DEFAULT 0",
            "ALTER TABLE monitors ADD COLUMN IF NOT EXISTS next_check_at TIMESTAMPTZ",
            "ALTER TABLE monitors ADD COLUMN IF NOT EXISTS last_status_code INTEGER",
            "ALTER TABLE monitors ADD COLUMN IF NOT EXISTS last_error TEXT",
            "ALTER TABLE monitors ADD COLUMN IF NOT EXISTS interval_seconds INTEGER DEFAULT 300",
            "ALTER TABLE monitors ADD COLUMN IF NOT EXISTS warning_state BOOLEAN DEFAULT FALSE",
            """CREATE TABLE IF NOT EXISTS telegram_integrations (
                id SERIAL PRIMARY KEY,
                user_identifier TEXT NOT NULL DEFAULT 'default',
                chat_id BIGINT,
                connect_code TEXT UNIQUE,
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TIMESTAMPTZ DEFAULT NOW(),
                connected_at TIMESTAMPTZ,
                expires_at TIMESTAMPTZ
            )""",
            """CREATE TABLE IF NOT EXISTS admin_audit_logs (
                id SERIAL PRIMARY KEY,
                admin_email TEXT NOT NULL,
                action TEXT NOT NULL,
                details JSONB,
                ip_address TEXT,
                created_at TIMESTAMPTZ DEFAULT NOW()
            )""",
            """CREATE TABLE IF NOT EXISTS app_users (
                id SERIAL PRIMARY KEY,
                google_id TEXT UNIQUE,
                email TEXT NOT NULL UNIQUE,
                name TEXT,
                avatar TEXT,
                email_verified BOOLEAN DEFAULT FALSE,
                docs_access BOOLEAN DEFAULT FALSE,
                created_at TIMESTAMPTZ DEFAULT NOW(),
                last_seen_at TIMESTAMPTZ DEFAULT NOW()
            )""",
        ]
        for stmt in stmts:
            try:
                await pool.execute(stmt)
            except Exception as exc:
                log.debug(f"Migration note: {exc}")
        log.info("DB migrations applied")

    # ── scheduling helpers ────────────────────────────────────────────────────
    async def _init_schedules(self) -> None:
        pool = get_pool()
        await pool.execute(
            """UPDATE monitors
               SET next_check_at = NOW() + (random() * 30 * interval '1 second')
               WHERE status != 'paused'
               AND (next_check_at IS NULL OR next_check_at < NOW() - INTERVAL '10 minutes')"""
        )
        log.info("Monitor schedules initialized with stagger")

    def _jitter(self) -> float:
        return random.uniform(-JITTER_MAX, JITTER_MAX)

    def _next_check_at(
        self,
        interval_s: int,
        consec_fail: int,
        last_status_code: Optional[int],
    ) -> datetime:
        if last_status_code in (429, 403) and consec_fail > 0:
            base = BACKOFF_429_INTERVAL if consec_fail < 3 else BACKOFF_429_INTERVAL * 2
        elif consec_fail >= BACKOFF_DEEP_THRESHOLD:
            base = BACKOFF_DEEP_INTERVAL
        elif consec_fail >= BACKOFF_SLOW_THRESHOLD:
            base = BACKOFF_SLOW_INTERVAL
        else:
            base = max(MIN_INTERVAL, min(interval_s, MAX_INTERVAL))

        delta = max(MIN_INTERVAL, base + self._jitter())
        return datetime.now(timezone.utc) + timedelta(seconds=delta)

    # ── deduplication ────────────────────────────────────────────────────────
    def _dedup_key(self, monitor: dict) -> Optional[str]:
        t = monitor.get("type", "http")
        target = monitor.get("target", "")
        if t in ("http", "api", "keyword"):
            try:
                netloc = urlparse(target if target.startswith("http") else f"https://{target}").netloc
                method = (monitor.get("http_method") or "GET").upper()
                return f"http|{netloc}|{method}"
            except Exception:
                return None
        if t == "port":
            host = target.replace("https://", "").replace("http://", "").split("/")[0]
            port = monitor.get("port", 0)
            return f"port|{host}|{port}"
        return None

    def _get_cached(self, key: str) -> Optional[CheckResult]:
        if key in self._dedup_cache:
            ts, result = self._dedup_cache[key]
            if time.monotonic() - ts < DEDUP_WINDOW:
                return result
            del self._dedup_cache[key]
        return None

    def _set_cache(self, key: str, result: CheckResult) -> None:
        self._dedup_cache[key] = (time.monotonic(), result)

    # ── main dispatcher ───────────────────────────────────────────────────────
    async def _dispatcher_loop(self) -> None:
        while self._running:
            await asyncio.sleep(10)
            try:
                pool = get_pool()
                due = await pool.fetch(
                    """SELECT id FROM monitors
                       WHERE status != 'paused'
                       AND next_check_at IS NOT NULL
                       AND next_check_at <= NOW()"""
                )
                for row in due:
                    mid = row["id"]
                    if mid not in self._active_checks:
                        self._active_checks.add(mid)
                        asyncio.create_task(self._run_check_guarded(mid))
            except Exception as exc:
                log.error(f"Dispatcher error: {exc}")

    async def _run_check_guarded(self, monitor_id: int) -> None:
        try:
            await self._run_check(monitor_id)
        finally:
            self._active_checks.discard(monitor_id)

    # ── check execution ───────────────────────────────────────────────────────
    async def _run_check(self, monitor_id: int) -> None:
        pool = get_pool()
        row = await pool.fetchrow("SELECT * FROM monitors WHERE id = $1", monitor_id)
        if not row or row["status"] == "paused":
            return

        monitor = dict(row)
        interval_s: int = monitor.get("interval_seconds") or monitor.get("interval") or 300
        consec_fail: int = monitor.get("consecutive_failures") or 0
        consec_succ: int = monitor.get("consecutive_successes") or 0
        old_status: str = monitor.get("status", "up")
        last_sc: Optional[int] = monitor.get("last_status_code")

        # Mark next check time immediately so dispatcher won't double-schedule
        await pool.execute(
            "UPDATE monitors SET next_check_at = $1 WHERE id = $2",
            self._next_check_at(interval_s, consec_fail, last_sc),
            monitor_id,
        )

        # Dedup check
        key = self._dedup_key(monitor)
        result = self._get_cached(key) if key else None
        if result is None:
            result = await self._do_check(monitor)
            if key:
                self._set_cache(key, result)
        else:
            log.debug(f"[{monitor['name']}] dedup hit from cache")

        # --- compute new state ---
        is_up = result.success

        if is_up:
            consec_fail = 0
            consec_succ += 1
        else:
            consec_fail += 1
            consec_succ = 0

        if is_up:
            if consec_succ >= SUCCESSES_FOR_RECOVERY or old_status not in ("down", "warning"):
                new_status = "up"
            else:
                new_status = old_status  # still recovering
        else:
            if consec_fail >= FAILURES_FOR_DOWN:
                new_status = "down"
            else:
                new_status = "warning"

        warning_state = new_status == "warning"
        backoff_level = (
            2 if consec_fail >= BACKOFF_DEEP_THRESHOLD
            else 1 if consec_fail >= BACKOFF_SLOW_THRESHOLD
            else 0
        )

        # Rate-limit flag
        is_rate_limited = result.http_status_code in (429, 403)
        if is_rate_limited:
            backoff_level = max(backoff_level, 1)

        # SSL expiry
        ssl_expires_at: Optional[str] = None
        if monitor.get("type") in ("http", "api") and (monitor.get("target") or "").startswith("https"):
            try:
                host = urlparse(monitor["target"]).hostname
                if host:
                    expiry = await get_ssl_expiry(host)
                    ssl_expires_at = expiry.isoformat() if expiry else None
            except Exception:
                pass

        # Recompute uptime 24h
        u_row = await pool.fetchrow(
            """SELECT COUNT(*) FILTER (WHERE status=1)::float / NULLIF(COUNT(*),0)*100 AS pct
               FROM uptime_logs WHERE monitor_id=$1 AND checked_at >= NOW()-INTERVAL '24 hours'""",
            monitor_id,
        )
        uptime_24h = round(u_row["pct"], 2) if u_row and u_row["pct"] is not None else None

        # Write uptime log
        await pool.execute(
            """INSERT INTO uptime_logs
               (monitor_id, status, response_time, http_status_code, region, is_slow_response, error)
               VALUES ($1, $2, $3, $4, $5, $6, $7)""",
            monitor_id,
            1 if is_up else 0,
            result.response_time_ms,
            result.http_status_code,
            monitor.get("regions", "us-east"),
            (
                monitor.get("response_time_threshold") is not None
                and result.response_time_ms is not None
                and result.response_time_ms > monitor["response_time_threshold"]
            ),
            result.error,
        )

        # Update monitor
        await pool.execute(
            """UPDATE monitors SET
               status = $1, last_checked_at = NOW(), last_response_time = $2,
               uptime_24h = $3, ssl_expires_at = COALESCE($4, ssl_expires_at),
               consecutive_failures = $5, consecutive_successes = $6,
               current_backoff_level = $7, warning_state = $8,
               last_status_code = $9, last_error = $10, updated_at = NOW()
               WHERE id = $11""",
            new_status, result.response_time_ms, uptime_24h, ssl_expires_at,
            consec_fail, consec_succ, backoff_level, warning_state,
            result.http_status_code, result.error, monitor_id,
        )

        # Incident management
        if new_status == "down" and old_status != "down":
            await pool.execute(
                "INSERT INTO incidents (monitor_id, cause) VALUES ($1, $2)",
                monitor_id, result.error or "Check failed",
            )
            log.warning(f"INCIDENT: [{monitor['name']}] id={monitor_id} is DOWN (fail #{consec_fail})")
        elif new_status == "up" and old_status in ("down", "warning"):
            await pool.execute(
                """UPDATE incidents SET resolved_at=NOW(), resolved=TRUE
                   WHERE monitor_id=$1 AND resolved=FALSE AND resolved_at IS NULL""",
                monitor_id,
            )
            log.info(f"RECOVERED: [{monitor['name']}] id={monitor_id} is UP again")

        # Telegram alerts on status change
        if new_status != old_status:
            asyncio.create_task(
                self._send_alerts(monitor, old_status, new_status, result)
            )

        lvl = logging.INFO if is_up else (logging.WARNING if new_status == "warning" else logging.ERROR)
        log.log(
            lvl,
            f"[{monitor['name']}] id={monitor_id} status={new_status} rt={result.response_time_ms}ms"
            + (f" err={result.error}" if result.error else "")
            + (f" backoff=L{backoff_level}" if backoff_level else "")
            + (" ⚠️429/403" if is_rate_limited else ""),
        )

    async def _do_check(self, monitor: dict) -> CheckResult:
        mtype = monitor.get("type", "http")
        target = monitor.get("target", "")
        try:
            if mtype in ("http", "api"):
                return await check_http(
                    target,
                    method=monitor.get("http_method") or "GET",
                    custom_headers=monitor.get("custom_headers"),
                    request_body=monitor.get("request_body"),
                )
            elif mtype == "keyword":
                return await check_http(
                    target,
                    method=monitor.get("http_method") or "GET",
                    custom_headers=monitor.get("custom_headers"),
                    request_body=monitor.get("request_body"),
                    keyword=monitor.get("keyword"),
                    keyword_exists=monitor.get("keyword_exists"),
                )
            elif mtype == "ping":
                return await check_ping(target)
            elif mtype == "port":
                return await check_port(target, monitor.get("port") or 80)
            elif mtype == "udp":
                return await check_udp(target, monitor.get("port") or 53)
            else:
                return CheckResult(False, None, None, f"Unknown type: {mtype}")
        except Exception as exc:
            return CheckResult(False, None, None, str(exc))

    # ── alerting ──────────────────────────────────────────────────────────────
    async def _send_alerts(
        self,
        monitor: dict,
        old_status: str,
        new_status: str,
        result: CheckResult,
    ) -> None:
        try:
            from monitoring.telegram_bot import send_monitor_alert
            pool = get_pool()
            rows = await pool.fetch(
                "SELECT chat_id FROM telegram_integrations WHERE status='connected'"
            )
            for row in rows:
                event = "up" if new_status == "up" else "down"
                await send_monitor_alert(
                    chat_id=row["chat_id"],
                    monitor_name=monitor.get("name", "Monitor"),
                    target=monitor.get("target", ""),
                    event=event,
                    error=result.error,
                    response_time=result.response_time_ms,
                )
        except Exception as exc:
            log.error(f"Alert send error: {exc}")


# Singleton
engine = MonitoringEngine()
