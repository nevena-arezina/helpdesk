import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import type { Reply } from "core/schemas/replies.ts";

// A ticket's replies, oldest first. ReplyForm adds sent replies to this cache.
export function useReplies(ticketId: number) {
  return useQuery({
    queryKey: ["replies", ticketId],
    queryFn: async () => {
      const { data } = await axios.get<{ replies: Reply[] }>(`/api/tickets/${ticketId}/replies`);
      return data.replies;
    },
  });
}
