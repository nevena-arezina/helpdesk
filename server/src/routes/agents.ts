import { Router } from "express";
import { requireAuth } from "../middleware/require-auth";
import { AI_AGENT_ID } from "core/constants/ai-agent.ts";
import prisma from "../db";

const router = Router();

// Everyone a ticket can be assigned to: all users who haven't been deleted,
// except the AI. Only the system assigns tickets to it.
router.get("/", requireAuth, async (_req, res) => {
  const agents = await prisma.user.findMany({
    where: { deletedAt: null, id: { not: AI_AGENT_ID } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  res.json({ agents });
});

export default router;
