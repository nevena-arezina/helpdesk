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

// One message in a ticket's thread, as the API returns it. user is the agent
// who wrote it: null for customer replies.
export interface Reply {
  id: number;
  body: string;
  senderType: SenderType;
  user: { id: string; name: string } | null;
  createdAt: string;
}
