import { Router } from "express";
import { requireAuth } from "../middleware/require-auth";
import prisma from "../db";

const router = Router();

router.get("/", requireAuth, async (_req, res) => {
  const tickets = await prisma.ticket.findMany({
    select: {
      id: true,
      subject: true,
      status: true,
      category: true,
      senderName: true,
      senderEmail: true,
      createdAt: true,
    },
    // Newest first; id breaks ties between tickets created in the same millisecond.
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  res.json({ tickets });
});

export default router;
