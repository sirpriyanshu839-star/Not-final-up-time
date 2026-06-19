import { Router } from "express";
import { db } from "@workspace/db";
import { integrationsTable } from "@workspace/db";

const router = Router();

router.get("/integrations", async (req, res) => {
  try {
    const integrations = await db.select().from(integrationsTable);
    res.json(
      integrations.map((i) => ({
        ...i,
        createdAt: undefined,
      }))
    );
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
