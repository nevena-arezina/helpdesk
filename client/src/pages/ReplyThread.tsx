import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import type { Reply } from "core/schemas/replies.ts";
import ErrorAlert from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import TicketMessage from "./TicketMessage";

// Long threads show only the latest replies until expanded. Hiding a single
// reply saves little, so a thread needs at least two to hide before it collapses.
const VISIBLE_REPLIES = 3;
const MIN_HIDDEN = 2;

interface ReplyThreadProps {
  ticketId: number;
  /** Shown on customer replies: they come from the ticket's sender. */
  senderName: string;
}

export default function ReplyThread({ ticketId, senderName }: ReplyThreadProps) {
  const [showAll, setShowAll] = useState(false);
  const { data: replies, isLoading, error } = useQuery({
    queryKey: ["replies", ticketId],
    queryFn: async () => {
      const { data } = await axios.get<{ replies: Reply[] }>(`/api/tickets/${ticketId}/replies`);
      return data.replies;
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4" aria-label="Loading replies">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
    );
  }

  if (error) {
    return <ErrorAlert message="Failed to load replies" />;
  }

  if (!replies?.length) {
    return (
      <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
        No replies yet
      </p>
    );
  }

  const hiddenCount = replies.length - VISIBLE_REPLIES;
  const collapsed = !showAll && hiddenCount >= MIN_HIDDEN;
  const visible = collapsed ? replies.slice(-VISIBLE_REPLIES) : replies;

  return (
    <div className="space-y-4">
      {collapsed && (
        <div className="flex items-center gap-3">
          <Separator className="flex-1" />
          <Button variant="outline" size="sm" onClick={() => setShowAll(true)}>
            Show {hiddenCount} earlier replies
          </Button>
          <Separator className="flex-1" />
        </div>
      )}
      <ol className="space-y-4" aria-label="Replies">
        {visible.map((reply) => (
          <li key={reply.id}>
            <TicketMessage
              // A missing user means the agent's account no longer exists.
              name={reply.senderType === "agent" ? (reply.user?.name ?? "Agent") : senderName}
              senderType={reply.senderType}
              createdAt={reply.createdAt}
              body={reply.body}
              bodyHtml={reply.bodyHtml}
              collapsible
            />
          </li>
        ))}
      </ol>
    </div>
  );
}
