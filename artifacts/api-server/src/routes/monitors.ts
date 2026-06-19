import { Router } from "express";
import { db } from "@workspace/db";
import {
  monitorsTable,
  uptimeLogsTable,
  incidentsTable,
} from "@workspace/db";
import { eq, desc, and, gte } from "drizzle-orm";
import {
  CreateMonitorBody,
  UpdateMonitorBody,
} from "@workspace/api-zod";
import { scheduleMonitor, unscheduleMonitor } from "../lib/monitoring-engine";

const router = Router();

// GET /api/monitors
router.get("/monitors", async (req, res) => {
  try {
    const monitors = await db
      .select()
      .from(monitorsTable)
      .orderBy(desc(monitorsTable.createdAt));
    res.json(monitors.map(serializeMonitor));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/monitors/summary
router.get("/monitors/summary", async (req, res) => {
  try {
    const monitors = await db.select().from(monitorsTable);
    const up = monitors.filter((m) => m.status === "up").length;
    const down = monitors.filter((m) => m.status === "down").length;
    const paused = monitors.filter((m) => m.status === "paused").length;

    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const logs24h = await db
      .select()
      .from(uptimeLogsTable)
      .where(gte(uptimeLogsTable.checkedAt, since24h));

    const totalChecks = logs24h.length;
    const successChecks = logs24h.filter((l) => l.status === 1).length;
    const overallUptime24h =
      totalChecks > 0 ? (successChecks / totalChecks) * 100 : 100;

    const incidents24h = await db
      .select()
      .from(incidentsTable)
      .where(gte(incidentsTable.startedAt, since24h));

    res.json({
      total: monitors.length,
      up,
      down,
      paused,
      pending: monitors.filter((m) => m.status === "pending").length,
      overallUptime24h: Math.round(overallUptime24h * 100) / 100,
      incidents24h: incidents24h.length,
      mtbf: null,
    });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/monitors/:id
router.get("/monitors/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [monitor] = await db
      .select()
      .from(monitorsTable)
      .where(eq(monitorsTable.id, id));
    if (!monitor) { res.status(404).json({ error: "Monitor not found" }); return; }
    res.json(serializeMonitor(monitor));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/monitors
router.post("/monitors", async (req, res) => {
  try {
    const body = CreateMonitorBody.parse(req.body);
    const [monitor] = await db
      .insert(monitorsTable)
      .values({
        name: body.name,
        type: body.type as "http" | "port" | "ping" | "keyword" | "api" | "udp",
        target: body.target,
        port: body.port ?? null,
        interval: body.interval ?? 60,
        status: "pending",
        httpMethod: body.httpMethod ?? null,
        keyword: body.keyword ?? null,
        keywordExists: body.keywordExists ?? null,
        customHeaders: body.customHeaders ?? null,
        requestBody: body.requestBody ?? null,
        responseTimeThreshold: body.responseTimeThreshold ?? null,
        regions: body.regions ?? "us-east",
      })
      .returning();
    // Immediately start pinging — no wait for 5-min rescan
    scheduleMonitor(monitor.id, monitor.interval);
    res.status(201).json(serializeMonitor(monitor));
  } catch (err) {
    req.log.error(err);
    res.status(400).json({ error: String(err) });
  }
});

// PUT /api/monitors/:id
router.put("/monitors/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const body = UpdateMonitorBody.parse(req.body);
    const [monitor] = await db
      .update(monitorsTable)
      .set({ ...body, updatedAt: new Date() })
      .where(eq(monitorsTable.id, id))
      .returning();
    if (!monitor) { res.status(404).json({ error: "Monitor not found" }); return; }
    res.json(serializeMonitor(monitor));
  } catch (err) {
    req.log.error(err);
    res.status(400).json({ error: String(err) });
  }
});

// DELETE /api/monitors/:id
router.delete("/monitors/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await db.delete(monitorsTable).where(eq(monitorsTable.id, id));
    unscheduleMonitor(id);
    res.status(204).send();
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/monitors/:id/pause
router.post("/monitors/:id/pause", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [monitor] = await db
      .update(monitorsTable)
      .set({ status: "paused", updatedAt: new Date() })
      .where(eq(monitorsTable.id, id))
      .returning();
    if (!monitor) { res.status(404).json({ error: "Monitor not found" }); return; }
    unscheduleMonitor(id); // stop pinging while paused
    res.json(serializeMonitor(monitor));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/monitors/:id/resume
router.post("/monitors/:id/resume", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [monitor] = await db
      .update(monitorsTable)
      .set({ status: "pending", updatedAt: new Date() })
      .where(eq(monitorsTable.id, id))
      .returning();
    if (!monitor) { res.status(404).json({ error: "Monitor not found" }); return; }
    scheduleMonitor(id, monitor.interval); // restart pinging immediately
    res.json(serializeMonitor(monitor));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/monitors/:id/stats
router.get("/monitors/:id/stats", async (req, res) => {
  try {
    const monitorId = parseInt(req.params.id);
    const stats = await computeStats(monitorId);
    res.json(stats);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/monitors/:id/logs
router.get("/monitors/:id/logs", async (req, res) => {
  try {
    const monitorId = parseInt(req.params.id);
    const logs = await db
      .select()
      .from(uptimeLogsTable)
      .where(eq(uptimeLogsTable.monitorId, monitorId))
      .orderBy(desc(uptimeLogsTable.checkedAt))
      .limit(100);
    res.json(
      logs.map((l) => ({
        ...l,
        checkedAt: l.checkedAt.toISOString(),
      }))
    );
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/monitors/:id/response-times
router.get("/monitors/:id/response-times", async (req, res) => {
  try {
    const monitorId = parseInt(req.params.id);
    const since = new Date(Date.now() - 60 * 60 * 1000);
    const logs = await db
      .select()
      .from(uptimeLogsTable)
      .where(
        and(
          eq(uptimeLogsTable.monitorId, monitorId),
          gte(uptimeLogsTable.checkedAt, since)
        )
      )
      .orderBy(uptimeLogsTable.checkedAt);
    res.json(
      logs.map((l) => ({
        time: l.checkedAt.toISOString(),
        responseTime: l.responseTime,
        status: l.status,
      }))
    );
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/monitors/:id/incidents
router.get("/monitors/:id/incidents", async (req, res) => {
  try {
    const monitorId = parseInt(req.params.id);
    const incidents = await db
      .select()
      .from(incidentsTable)
      .where(eq(incidentsTable.monitorId, monitorId))
      .orderBy(desc(incidentsTable.startedAt))
      .limit(20);
    res.json(
      incidents.map((i) => ({
        ...i,
        startedAt: i.startedAt.toISOString(),
        resolvedAt: i.resolvedAt?.toISOString() ?? null,
        durationMinutes: i.resolvedAt
          ? Math.round(
              (i.resolvedAt.getTime() - i.startedAt.getTime()) / 60000
            )
          : null,
      }))
    );
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

async function computeStats(monitorId: number) {
  const now = Date.now();
  const windows = {
    h24: new Date(now - 24 * 60 * 60 * 1000),
    d7: new Date(now - 7 * 24 * 60 * 60 * 1000),
    d30: new Date(now - 30 * 24 * 60 * 60 * 1000),
    d90: new Date(now - 90 * 24 * 60 * 60 * 1000),
  };

  const logs = await db
    .select()
    .from(uptimeLogsTable)
    .where(
      and(
        eq(uptimeLogsTable.monitorId, monitorId),
        gte(uptimeLogsTable.checkedAt, windows.d90)
      )
    )
    .orderBy(desc(uptimeLogsTable.checkedAt));

  function calcUptime(since: Date) {
    const filtered = logs.filter((l) => l.checkedAt >= since);
    if (filtered.length === 0) return 100;
    const success = filtered.filter((l) => l.status === 1).length;
    return Math.round((success / filtered.length) * 10000) / 100;
  }

  const responseTimes = logs
    .filter((l) => l.responseTime !== null)
    .map((l) => l.responseTime as number);

  return {
    monitorId,
    uptime24h: calcUptime(windows.h24),
    uptime7d: calcUptime(windows.d7),
    uptime30d: calcUptime(windows.d30),
    uptime90d: calcUptime(windows.d90),
    totalChecks: logs.length,
    successChecks: logs.filter((l) => l.status === 1).length,
    avgResponseTime:
      responseTimes.length > 0
        ? Math.round(
            responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
          )
        : null,
    minResponseTime: responseTimes.length > 0 ? Math.min(...responseTimes) : null,
    maxResponseTime: responseTimes.length > 0 ? Math.max(...responseTimes) : null,
    mtbf: null,
  };
}

function serializeMonitor(m: typeof monitorsTable.$inferSelect) {
  return {
    ...m,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt?.toISOString() ?? null,
    lastCheckedAt: m.lastCheckedAt?.toISOString() ?? null,
    sslExpiresAt: m.sslExpiresAt ?? null,
    domainExpiresAt: m.domainExpiresAt ?? null,
  };
}

export default router;
