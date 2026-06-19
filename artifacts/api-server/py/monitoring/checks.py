"""
Real monitoring checks using:
  - aiohttp      : HTTP/HTTPS/keyword checks (async, connection pooling)
  - icmplib      : ICMP ping (unprivileged SOCK_DGRAM, no root needed on Linux)
  - asyncio      : TCP port checks
  - cryptography : SSL cert X.509 expiry parsing
  - asyncio+ssl  : SSL handshake to fetch the certificate
"""
from __future__ import annotations

import asyncio
import ssl
import subprocess
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Optional

import aiohttp
import icmplib
from cryptography import x509

# ── shared aiohttp connector (reuse across checks) ──────────────────────────
_connector: aiohttp.TCPConnector | None = None


def get_connector() -> aiohttp.TCPConnector:
    global _connector
    if _connector is None or _connector.closed:
        _connector = aiohttp.TCPConnector(
            limit=200,
            ttl_dns_cache=300,
            ssl=False,  # we validate manually per-request when needed
        )
    return _connector


# ── result dataclass ─────────────────────────────────────────────────────────
@dataclass
class CheckResult:
    success: bool
    response_time_ms: Optional[int]
    http_status_code: Optional[int]
    error: Optional[str]


# ── HTTP / HTTPS / API / Keyword ─────────────────────────────────────────────
async def check_http(
    target: str,
    method: str = "GET",
    custom_headers: Optional[str] = None,
    request_body: Optional[str] = None,
    keyword: Optional[str] = None,
    keyword_exists: Optional[bool] = None,
    timeout_s: float = 10.0,
) -> CheckResult:
    url = target if target.startswith("http") else f"https://{target}"

    headers: dict[str, str] = {"User-Agent": "UptimeWatchBot/1.0 (+https://yourdomain.in/bot)"}
    if custom_headers:
        try:
            import json
            headers.update(json.loads(custom_headers))
        except Exception:
            pass

    ssl_ctx = ssl.create_default_context()
    connector = aiohttp.TCPConnector(ssl=ssl_ctx, limit=50, ttl_dns_cache=300)

    t0 = time.perf_counter()
    try:
        async with aiohttp.ClientSession(
            connector=connector,
            connector_owner=True,
        ) as session:
            async with session.request(
                method.upper(),
                url,
                headers=headers,
                data=request_body if request_body and method.upper() in ("POST", "PUT", "PATCH") else None,
                timeout=aiohttp.ClientTimeout(total=timeout_s),
                allow_redirects=True,
                ssl=ssl_ctx,
            ) as resp:
                elapsed_ms = int((time.perf_counter() - t0) * 1000)
                status = resp.status

                if keyword is not None:
                    body = await resp.text(errors="replace")
                    found = keyword in body
                    should_exist = keyword_exists if keyword_exists is not None else True
                    success = found if should_exist else not found
                    error = None if success else f"Keyword {'not found' if should_exist else 'found'}: {keyword!r}"
                    return CheckResult(success, elapsed_ms, status, error)

                success = 200 <= status < 400
                return CheckResult(
                    success, elapsed_ms, status,
                    None if success else f"HTTP {status}"
                )

    except aiohttp.ClientSSLError as e:
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return CheckResult(False, elapsed_ms, None, f"SSL error: {e}")
    except aiohttp.ClientConnectorError as e:
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return CheckResult(False, elapsed_ms, None, f"Connection error: {e}")
    except asyncio.TimeoutError:
        return CheckResult(False, int(timeout_s * 1000), None, "Request timed out")
    except Exception as e:
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return CheckResult(False, elapsed_ms, None, str(e))


# ── ICMP Ping (real, unprivileged) ───────────────────────────────────────────
async def check_ping(host: str, timeout_s: float = 5.0) -> CheckResult:
    """
    Uses icmplib with privileged=False (SOCK_DGRAM) — works without root on Linux.
    Falls back to subprocess `ping` if SOCK_DGRAM is blocked.
    """
    # Strip protocol if user passes a URL
    host = host.replace("https://", "").replace("http://", "").split("/")[0].split(":")[0]

    t0 = time.perf_counter()
    try:
        host_obj = await asyncio.get_event_loop().run_in_executor(
            None,
            lambda: icmplib.ping(host, count=1, timeout=timeout_s, privileged=False),
        )
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        if host_obj.is_alive:
            rtt = int(host_obj.avg_rtt) if host_obj.avg_rtt else elapsed_ms
            return CheckResult(True, rtt, None, None)
        return CheckResult(False, elapsed_ms, None, "Host unreachable (ICMP timeout)")
    except icmplib.SocketPermissionError:
        # Fallback: subprocess ping
        return await _ping_subprocess(host, timeout_s)
    except icmplib.NameLookupError:
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return CheckResult(False, elapsed_ms, None, f"DNS lookup failed: {host}")
    except Exception as e:
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return CheckResult(False, elapsed_ms, None, str(e))


async def _ping_subprocess(host: str, timeout_s: float) -> CheckResult:
    t0 = time.perf_counter()
    try:
        proc = await asyncio.create_subprocess_exec(
            "ping", "-c", "1", "-W", str(int(timeout_s)), host,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, _ = await asyncio.wait_for(proc.communicate(), timeout=timeout_s + 2)
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        output = stdout.decode()
        success = "1 received" in output or "1 packets received" in output
        if success:
            import re
            m = re.search(r"time[=<](\d+\.?\d*)", output)
            rtt = int(float(m.group(1))) if m else elapsed_ms
            return CheckResult(True, rtt, None, None)
        return CheckResult(False, elapsed_ms, None, "Host unreachable")
    except Exception as e:
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return CheckResult(False, elapsed_ms, None, str(e))


# ── TCP Port ─────────────────────────────────────────────────────────────────
async def check_port(host: str, port: int, timeout_s: float = 10.0) -> CheckResult:
    host = host.replace("https://", "").replace("http://", "").split("/")[0].split(":")[0]
    t0 = time.perf_counter()
    try:
        reader, writer = await asyncio.wait_for(
            asyncio.open_connection(host, port),
            timeout=timeout_s,
        )
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        writer.close()
        try:
            await writer.wait_closed()
        except Exception:
            pass
        return CheckResult(True, elapsed_ms, None, None)
    except asyncio.TimeoutError:
        return CheckResult(False, int(timeout_s * 1000), None, "Connection timed out")
    except ConnectionRefusedError:
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return CheckResult(False, elapsed_ms, None, f"Connection refused on port {port}")
    except Exception as e:
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return CheckResult(False, elapsed_ms, None, str(e))


# ── SSL Certificate Expiry ────────────────────────────────────────────────────
async def get_ssl_expiry(hostname: str) -> Optional[datetime]:
    """
    Opens a TLS connection, grabs the DER cert, parses it with `cryptography`
    to get the exact not_valid_after timestamp (timezone-aware UTC).
    """
    hostname = hostname.replace("https://", "").replace("http://", "").split("/")[0].split(":")[0]
    ctx = ssl.create_default_context()
    try:
        reader, writer = await asyncio.wait_for(
            asyncio.open_connection(hostname, 443, ssl=ctx),
            timeout=8.0,
        )
        ssl_obj = writer.get_extra_info("ssl_object")
        der_cert = ssl_obj.getpeercert(binary_form=True)
        writer.close()
        try:
            await writer.wait_closed()
        except Exception:
            pass
        cert = x509.load_der_x509_certificate(der_cert)
        # not_valid_after_utc is tz-aware (Python ≥3.11); fallback for older
        try:
            return cert.not_valid_after_utc
        except AttributeError:
            return cert.not_valid_after.replace(tzinfo=timezone.utc)
    except Exception:
        return None


# ── UDP (TCP fallback — real UDP is fire-and-forget, not detectable) ──────────
async def check_udp(host: str, port: int) -> CheckResult:
    return await check_port(host, port)
