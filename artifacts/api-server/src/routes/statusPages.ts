import { Router } from "express";
import { db } from "@workspace/db";
import { statusPagesTable, monitorsTable, uptimeLogsTable } from "@workspace/db";
import { eq, and, gte } from "drizzle-orm";
import { CreateStatusPageBody } from "@workspace/api-zod";

const router = Router();

// GET /api/status-pages
router.get("/status-pages", async (req, res) => {
  try {
    const pages = await db.select().from(statusPagesTable);
    res.json(pages.map(serializePage));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/status-pages
router.post("/status-pages", async (req, res) => {
  try {
    const body = CreateStatusPageBody.parse(req.body);
    const [page] = await db
      .insert(statusPagesTable)
      .values({
        name: body.name,
        slug: body.slug,
        description: body.description ?? null,
        isPublic: body.isPublic ?? true,
        monitorIds: JSON.stringify(body.monitorIds ?? []),
      })
      .returning();
    res.status(201).json(serializePage(page));
  } catch (err) {
    req.log.error(err);
    res.status(400).json({ error: String(err) });
  }
});

// GET /api/status-pages/:id
router.get("/status-pages/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [page] = await db.select().from(statusPagesTable).where(eq(statusPagesTable.id, id));
    if (!page) { res.status(404).json({ error: "Status page not found" }); return; }
    res.json(serializePage(page));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /api/status-pages/:id
router.delete("/status-pages/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    await db.delete(statusPagesTable).where(eq(statusPagesTable.id, id));
    res.status(204).send();
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/status/:slug
router.get("/status/:slug", async (req, res) => {
  try {
    const [page] = await db
      .select()
      .from(statusPagesTable)
      .where(eq(statusPagesTable.slug, req.params.slug));
    if (!page) { res.status(404).json({ error: "Status page not found" }); return; }

    const monitorIds: number[] = JSON.parse(page.monitorIds || "[]");
    const monitors = await db.select().from(monitorsTable);
    const pageMonitors = monitorIds.length > 0
      ? monitors.filter((m) => monitorIds.includes(m.id))
      : monitors;

    const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const monitorData = await Promise.all(
      pageMonitors.map(async (m) => {
        const logs = await db
          .select()
          .from(uptimeLogsTable)
          .where(
            and(
              eq(uptimeLogsTable.monitorId, m.id),
              gte(uptimeLogsTable.checkedAt, since7d)
            )
          );
        const logs24h = logs.filter((l) => l.checkedAt >= since24h);
        const uptime24h = logs24h.length > 0
          ? (logs24h.filter((l) => l.status === 1).length / logs24h.length) * 100
          : 100;
        const uptime7d = logs.length > 0
          ? (logs.filter((l) => l.status === 1).length / logs.length) * 100
          : 100;
        return {
          name: m.name,
          status: m.status,
          uptime24h: Math.round(uptime24h * 100) / 100,
          uptime7d: Math.round(uptime7d * 100) / 100,
          lastResponseTime: m.lastResponseTime ?? null,
        };
      })
    );

    const hasDown = monitorData.some((m) => m.status === "down");
    const hasPartial = monitorData.some((m) => m.uptime24h < 99);
    const overallStatus = hasDown ? "major_outage" : hasPartial ? "partial_outage" : "operational";

    res.json({
      name: page.name,
      slug: page.slug,
      description: page.description ?? null,
      overallStatus,
      monitors: monitorData,
    });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

function serializePage(p: typeof statusPagesTable.$inferSelect) {
  return {
    ...p,
    monitorIds: JSON.parse(p.monitorIds || "[]"),
    createdAt: p.createdAt.toISOString(),
  };
}

export default router;
