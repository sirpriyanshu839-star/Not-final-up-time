import { Router } from "express";
import { db } from "@workspace/db";
import { teamMembersTable } from "@workspace/db";
import { desc } from "drizzle-orm";

const router = Router();

router.get("/team/members", async (req, res) => {
  try {
    const members = await db
      .select()
      .from(teamMembersTable)
      .orderBy(desc(teamMembersTable.joinedAt));
    res.json(
      members.map((m) => ({
        ...m,
        joinedAt: m.joinedAt.toISOString(),
      }))
    );
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
