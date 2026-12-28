import { Router } from "express";
import { ticketListQuerySchema, type TicketListResponse } from "core/schemas/tickets.ts";
import type { Prisma } from "../generated/prisma/client";
import { requireAuth } from "../middleware/require-auth";
import { validate } from "../lib/validate";
import prisma from "../db";

// contains becomes SQL ILIKE, where % and _ are wildcards. Escape them (and the
// escape character itself) so they're searched for as plain text.
const escapeLike = (text: string) => text.replace(/[\\%_]/g, "\\$&");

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
  const where = {
    status,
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

export default router;
