import { z } from "zod/v4";
import { ticketCategories } from "../constants/ticket-category.ts";
import { agentTicketStatuses } from "../constants/ticket-status.ts";

export const inboundEmailSchema = z.object({
  from: z.email("Invalid email address"),
  fromName: z.string().trim().min(1, "Sender name is required").max(255, "Sender name is too long"),
  subject: z.string().trim().min(1, "Subject is required").max(255, "Subject is too long"),
  body: z.string().min(1, "Body is required").max(1000, "Body is too long"),
  bodyHtml: z.string().max(2000, "HTML body is too long").optional(),
});

export type InboundEmailInput = z.infer<typeof inboundEmailSchema>;

export const ticketSortFields = [
  "subject",
  "senderName",
  "status",
  "category",
  "createdAt",
] as const;

export type TicketSortField = (typeof ticketSortFields)[number];

// Any of the fields, at least one. null unassigns or clears the category.
export const updateTicketSchema = z
  .object({
    assignedToId: z.string().min(1, "Invalid agent").nullable().optional(),
    status: z.enum(agentTicketStatuses, "Invalid status").optional(),
    category: z.enum(ticketCategories, "Invalid category").nullable().optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    error: "Nothing to update",
  });

export type UpdateTicketInput = z.infer<typeof updateTicketSchema>;

export const ticketListQuerySchema = z.object({
  sortBy: z.enum(ticketSortFields).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
  status: z.enum(agentTicketStatuses).optional(),
  category: z.enum(ticketCategories).optional(),
  // Blank searches are treated as no search.
  search: z
    .string()
    .trim()
    .max(200, "Search must be at most 200 characters")
    .transform((value) => value || undefined)
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});

export type TicketListQuery = z.infer<typeof ticketListQuerySchema>;

// One page of tickets, plus how many match in total across all pages.
export interface TicketListResponse<T> {
  tickets: T[];
  total: number;
  page: number;
  pageSize: number;
}

// POST /api/tickets/:id/summary returns a fresh AI summary of the ticket and
// its replies. Nothing is saved: every request generates a new one.
export interface TicketSummary {
  summary: string;
}

// GET /api/tickets/stats: the dashboard's numbers. Totals count only the
// tickets agents see (open, resolved, closed). aiResolutionRate is the share of
// resolved tickets the AI resolved, as a percentage with one decimal.
// avgResolutionTime is in seconds; 0 when nothing has been resolved yet.
export interface TicketStats {
  totalTickets: number;
  openTickets: number;
  resolvedByAI: number;
  aiResolutionRate: number;
  avgResolutionTime: number;
}

// GET /api/tickets/stats/daily-volume: tickets created on each of the last 30
// days (UTC), oldest first, today included. Days without tickets are 0. Counts
// the same tickets as totalTickets.
export interface DailyTicketVolume {
  data: { date: string; tickets: number }[];
}
