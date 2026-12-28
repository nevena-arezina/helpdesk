import { z } from "zod/v4";
import { ticketCategories } from "../constants/ticket-category.ts";
import { ticketStatuses } from "../constants/ticket-status.ts";

export const inboundEmailSchema = z.object({
  from: z.email("Invalid email address"),
  fromName: z.string().trim().min(1, "Sender name is required"),
  subject: z.string().trim().min(1, "Subject is required"),
  body: z.string().min(1, "Body is required"),
  bodyHtml: z.string().optional(),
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

export const ticketListQuerySchema = z.object({
  sortBy: z.enum(ticketSortFields).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
  status: z.enum(ticketStatuses).optional(),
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
