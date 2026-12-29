import { z } from "zod/v4";
import type { SenderType } from "../constants/sender-type.ts";

export const createReplySchema = z.object({
  body: z
    .string("Reply is required")
    .trim()
    .min(1, "Reply is required")
    .max(10000, "Reply must be at most 10,000 characters"),
});

export type CreateReplyInput = z.infer<typeof createReplySchema>;

// POST /api/tickets/:ticketId/replies/polish takes a draft shaped like
// CreateReplyInput and returns the AI-improved text. Nothing is saved.
export interface PolishedReply {
  body: string;
}

// One message in a ticket's thread, as the API returns it. user is the agent
// who wrote it: null for customer replies. bodyHtml is set for customer
// replies whose email had an HTML part.
export interface Reply {
  id: number;
  body: string;
  bodyHtml: string | null;
  senderType: SenderType;
  user: { id: string; name: string } | null;
  createdAt: string;
}
