import { Router } from "express";
import { createReplySchema, type PolishedReply } from "core/schemas/replies.ts";
import type { Prisma } from "../generated/prisma/client";
import { requireAuth } from "../middleware/require-auth";
import { validate } from "../lib/validate";
import { parseId } from "../lib/parse-id";
import { polishReply } from "../lib/ai";
import prisma from "../db";

const replySelect = {
  id: true,
  body: true,
  bodyHtml: true,
  senderType: true,
  user: { select: { id: true, name: true } },
  createdAt: true,
} satisfies Prisma.ReplySelect;

// Mounted at /api/tickets/:ticketId/replies, so it needs the parent's params.
const router = Router({ mergeParams: true });

router.get("/", requireAuth, async (req, res) => {
  const ticketId = parseId(req.params.ticketId);
  if (!ticketId) {
    res.status(400).json({ error: "Invalid ticket ID" });
    return;
  }

  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId }, select: { id: true } });
  if (!ticket) {
    res.status(404).json({ error: "Ticket not found" });
    return;
  }

  const replies = await prisma.reply.findMany({
    where: { ticketId },
    // Oldest first, like an email thread. id breaks ties.
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: replySelect,
  });

  res.json({ replies });
});

router.post("/", requireAuth, async (req, res) => {
  const ticketId = parseId(req.params.ticketId);
  if (!ticketId) {
    res.status(400).json({ error: "Invalid ticket ID" });
    return;
  }

  const data = validate(createReplySchema, req.body, res);
  if (!data) return;

  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId }, select: { id: true } });
  if (!ticket) {
    res.status(404).json({ error: "Ticket not found" });
    return;
  }

  const reply = await prisma.reply.create({
    data: {
      body: data.body,
      senderType: "agent",
      ticketId,
      userId: req.user.id,
    },
    select: replySelect,
  });

  res.status(201).json(reply);
});

// Rewrites the agent's draft with AI. Nothing is saved: the client puts the
// result back in the textbox for the agent to review before sending.
router.post("/polish", requireAuth, async (req, res) => {
  const ticketId = parseId(req.params.ticketId);
  if (!ticketId) {
    res.status(400).json({ error: "Invalid ticket ID" });
    return;
  }

  const data = validate(createReplySchema, req.body, res);
  if (!data) return;

  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    select: { subject: true, senderName: true },
  });
  if (!ticket) {
    res.status(404).json({ error: "Ticket not found" });
    return;
  }

  const body = await polishReply({
    draft: data.body,
    subject: ticket.subject,
    customerName: ticket.senderName,
    agentName: req.user.name,
  });
  if (!body) {
    res.status(502).json({ error: "Couldn't polish the reply. Please try again." });
    return;
  }

  res.json({ body } satisfies PolishedReply);
});

export default router;
