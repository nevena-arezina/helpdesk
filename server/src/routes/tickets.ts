import { Router } from "express";
import { ticketListQuerySchema } from "core/schemas/tickets.ts";
import { requireAuth } from "../middleware/require-auth";
import { validate } from "../lib/validate";
import prisma from "../db";

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  const query = validate(ticketListQuerySchema, req.query, res);
  if (!query) return;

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
    // id breaks ties (same subject, status, etc.) so the order is stable.
    orderBy: [{ [query.sortBy]: query.sortOrder }, { id: query.sortOrder }],
  });
  res.json({ tickets });
});

export default router;
