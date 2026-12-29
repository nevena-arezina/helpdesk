import { Router } from "express";
import {
  updateTicketSchema,
  ticketListQuerySchema,
  type TicketListResponse,
  type TicketSummary,
} from "core/schemas/tickets.ts";
import { agentTicketStatuses } from "core/constants/ticket-status.ts";
import type { Prisma } from "../generated/prisma/client";
import { requireAuth } from "../middleware/require-auth";
import { validate } from "../lib/validate";
import { parseId } from "../lib/parse-id";
import { summarizeTicket } from "../lib/ai";
import prisma from "../db";

// contains becomes SQL ILIKE, where % and _ are wildcards. Escape them (and the
// escape character itself) so they're searched for as plain text.
const escapeLike = (text: string) => text.replace(/[\\%_]/g, "\\$&");

// What the detail page gets for one ticket. The client sanitizes bodyHtml
// before rendering it.
const ticketDetailSelect = {
  id: true,
  subject: true,
  body: true,
  bodyHtml: true,
  status: true,
  category: true,
  senderName: true,
  senderEmail: true,
  assignedTo: { select: { id: true, name: true } },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.TicketSelect;

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  const query = validate(ticketListQuerySchema, req.query, res);
  if (!query) return;

  const { sortBy, sortOrder, status, category, search, page, pageSize } = query;
  const contains = {
    contains: search && escapeLike(search),
    mode: "insensitive",
  } as const;

  // Filters left out of the query string are undefined, which Prisma ignores.
  // Without a status filter, tickets the AI is still working on (new,
  // processing) stay hidden: agents only ever see the statuses they can set.
  const where = {
    status: status ?? { in: [...agentTicketStatuses] },
    category,
    ...(search && {
      OR: [
        { subject: contains },
        { senderName: contains },
        { senderEmail: contains },
      ],
    }),
  } satisfies Prisma.TicketWhereInput;

  const [tickets, total] = await Promise.all([
    prisma.ticket.findMany({
      where,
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
      orderBy: [{ [sortBy]: sortOrder }, { id: sortOrder }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.ticket.count({ where }),
  ]);

  res.json({ tickets, total, page, pageSize } satisfies TicketListResponse<unknown>);
});

router.get("/:id", requireAuth, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "Invalid ticket ID" });
    return;
  }

  const ticket = await prisma.ticket.findUnique({
    where: { id },
    select: ticketDetailSelect,
  });

  if (!ticket) {
    res.status(404).json({ error: "Ticket not found" });
    return;
  }

  res.json(ticket);
});

// Summarizes the ticket and its replies with AI. Nothing is saved: the thread
// changes as replies come in, so every request generates a fresh summary.
router.post("/:id/summary", requireAuth, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "Invalid ticket ID" });
    return;
  }

  const ticket = await prisma.ticket.findUnique({
    where: { id },
    select: {
      subject: true,
      body: true,
      senderName: true,
      replies: {
        // Oldest first, like the thread on the page. id breaks ties.
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { body: true, senderType: true, user: { select: { name: true } } },
      },
    },
  });
  if (!ticket) {
    res.status(404).json({ error: "Ticket not found" });
    return;
  }

  const summary = await summarizeTicket({
    subject: ticket.subject,
    messages: [
      { author: ticket.senderName, senderType: "customer", body: ticket.body },
      ...ticket.replies.map((reply) => ({
        // Customer replies have no user; an agent's user is null once deleted.
        author: reply.senderType === "customer" ? ticket.senderName : (reply.user?.name ?? "Agent"),
        senderType: reply.senderType,
        body: reply.body,
      })),
    ],
  });
  if (!summary) {
    res.status(502).json({ error: "Couldn't summarize the ticket. Please try again." });
    return;
  }

  res.json({ summary } satisfies TicketSummary);
});

router.patch("/:id", requireAuth, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "Invalid ticket ID" });
    return;
  }

  const data = validate(updateTicketSchema, req.body, res);
  if (!data) return;

  const ticket = await prisma.ticket.findUnique({ where: { id }, select: { id: true } });
  if (!ticket) {
    res.status(404).json({ error: "Ticket not found" });
    return;
  }

  // Only users who still exist can be given tickets.
  if (data.assignedToId) {
    const agent = await prisma.user.findFirst({
      where: { id: data.assignedToId, deletedAt: null },
      select: { id: true },
    });
    if (!agent) {
      res.status(400).json({ error: "Invalid agent" });
      return;
    }
  }

  const updated = await prisma.ticket.update({
    where: { id },
    // Fields left out are undefined, which Prisma leaves unchanged.
    data: {
      assignedToId: data.assignedToId,
      status: data.status,
      category: data.category,
    },
    select: ticketDetailSelect,
  });

  res.json(updated);
});

export default router;
