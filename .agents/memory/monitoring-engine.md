---
name: Monitoring engine pattern
description: The background monitoring engine pattern used in the api-server for UptimeWatch.
---

## Pattern
`artifacts/api-server/src/lib/monitoring-engine.ts` exports `startMonitoringEngine()` which is called from `app.ts` at server boot.

## How it works
- `startMonitoringEngine()` calls `scheduleAll()` immediately, then reschedules every 5 minutes to pick up new/updated monitors.
- `scheduleAll()` fetches all non-paused monitors from DB and calls `scheduleMonitor(id, interval)` for any not already tracked.
- `scheduleMonitor()` runs an immediate check, then sets a recurring `setInterval` using the monitor's configured interval (in seconds).
- `monitorTimers` Map tracks running timers by monitor ID to avoid duplicate scheduling.
- `unscheduleMonitor(id)` clears and removes a timer (call when monitor is paused or deleted).

## Check types
- HTTP/API: Node.js `http`/`https` module, reads status code and response time.
- Port/TCP: `net.Socket` connect check.
- Ping: `child_process.exec` with system `ping -c 1`.
- Keyword: Same as HTTP but reads body and checks for keyword presence/absence.
- UDP: TCP fallback (approximation) since raw UDP sockets require elevated privileges.
- SSL: `tls.connect` to read `getPeerCertificate().valid_to`.

## Multi-location consensus
Checks run for each configured region in parallel. A monitor flips to "down" only if `failCount > results.length / 2` (majority failure). This prevents false positives from single-region blips.

## Incident lifecycle
- New incident created when monitor transitions from non-down → down.
- Open incident resolved (resolvedAt set) when monitor transitions down → up.
