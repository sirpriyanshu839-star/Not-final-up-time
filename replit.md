# UptimeWatch

A full-featured uptime monitoring platform — UptimeRobot alternative. Monitors websites, APIs, ports, ping, keywords, and UDP endpoints with a real background engine running checks every 60 seconds.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/uptime-web run dev` — run the frontend (dynamic port from PORT env)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React 19 + Vite + Tailwind CSS + shadcn/ui + Recharts + Framer Motion + Wouter
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — Single source of truth for API contracts
- `lib/db/src/schema/` — DB schema (monitors, uptimeLogs, incidents, statusPages, integrations, teamMembers)
- `artifacts/api-server/src/routes/` — Express route handlers
- `artifacts/api-server/src/lib/monitoring-engine.ts` — Background monitoring engine
- `artifacts/uptime-web/src/pages/` — Frontend pages
- `lib/api-client-react/src/generated/` — Generated React Query hooks (do not edit)
- `lib/api-zod/src/generated/` — Generated Zod schemas (do not edit)

## Architecture decisions

- Contract-first API: OpenAPI spec → Orval codegen → typed hooks + Zod schemas. Never hand-write types that codegen produces.
- Background monitoring engine starts on server boot via `startMonitoringEngine()` in `app.ts`. Uses `setInterval` per monitor, re-scans every 5 minutes to pick up new monitors.
- Multi-location consensus: a monitor only flips to "down" if the majority of configured regions report failure (false positive prevention).
- Incidents are auto-created on first failure and auto-resolved when the monitor recovers.
- Uptime % = (successful checks / total checks) * 100 calculated per time window (24h, 7d, 30d, 90d).

## Product

- **Landing page** `/` — Marketing page with green "Get started" CTA
- **Monitors dashboard** `/monitors` — Summary cards + monitor list with live uptime stats
- **Create monitor** `/monitors/new` — Multi-step wizard (type, config, status page)
- **Monitor detail** `/monitors/:id` — Response time chart, uptime stats, incidents, SSL info
- **Public status page** `/status/:slug` — Public uptime page for sharing
- **Integrations** `/integrations` — 12 integration channels (Discord, Telegram, Slack, etc.)
- **Settings** `/settings` — Team members (max 3: Owner + 2 Members)

## Monitor types supported

- HTTP/HTTPS (GET, POST, PUT, DELETE with custom headers + body)
- Port/TCP (raw TCP handshake)
- Ping/ICMP (via system ping command)
- Keyword (fetch page body, check for keyword presence/absence)
- API (advanced HTTP with auth headers)
- UDP (TCP fallback approximation)

## API Endpoints

All endpoints at `/api/*`:

- `GET /api/monitors` — list all monitors
- `POST /api/monitors` — create monitor
- `GET /api/monitors/summary` — dashboard summary stats
- `GET /api/monitors/:id` — get monitor
- `PUT /api/monitors/:id` — update monitor
- `DELETE /api/monitors/:id` — delete monitor
- `POST /api/monitors/:id/pause` — pause monitor
- `POST /api/monitors/:id/resume` — resume monitor
- `GET /api/monitors/:id/stats` — uptime stats (24h/7d/30d/90d)
- `GET /api/monitors/:id/logs` — recent uptime logs
- `GET /api/monitors/:id/response-times` — chart data (last hour)
- `GET /api/monitors/:id/incidents` — incident history
- `GET /api/status-pages` — list status pages
- `POST /api/status-pages` — create status page
- `GET /api/status-pages/:id` — get status page
- `DELETE /api/status-pages/:id` — delete status page
- `GET /api/status/:slug` — public status page data
- `GET /api/integrations` — list integrations
- `GET /api/team/members` — list team members

## Gotchas

- The monitoring engine starts automatically on server boot — monitors begin checking immediately.
- Notification delivery (SMS, Voice, Push) is not implemented — marked "Upcoming" in UI.
- `pnpm --filter @workspace/db run push` must be run after any schema changes.
- After any OpenAPI spec change, run codegen before using updated types.
- Never use `console.log` in server code — use `req.log` (in handlers) or `logger` (non-request code).
- Do NOT add query params to endpoints that share path params in Orval — causes TS2308 collision in `lib/api-zod`.

## User preferences

_Populate as you build._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
