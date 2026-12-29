import { useState } from "react";
import { ChevronsUp } from "lucide-react";
import ErrorAlert from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useReplies } from "@/hooks/use-replies";
import TicketMessage from "./TicketMessage";
import TimelineItem from "./TimelineItem";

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
  const { data: replies, isLoading, error } = useReplies(ticketId);

  if (isLoading) {
    return (
      <div className="space-y-4" aria-label="Loading replies">
        {[1, 2].map((key) => (
          <TimelineItem key={key} marker={<Skeleton className="size-8 rounded-full" />}>
            <Skeleton className="h-28" />
          </TimelineItem>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <TimelineItem>
        <ErrorAlert message="Failed to load replies" />
      </TimelineItem>
    );
  }

  if (!replies?.length) {
    return (
      <TimelineItem>
        <p className="rounded-xl border border-dashed px-4 py-4 text-center text-sm text-muted-foreground">
          No replies yet
        </p>
      </TimelineItem>
    );
  }

  const hiddenCount = replies.length - VISIBLE_REPLIES;
  const collapsed = !showAll && hiddenCount >= MIN_HIDDEN;
  const visible = collapsed ? replies.slice(-VISIBLE_REPLIES) : replies;

  return (
    <div className="space-y-4">
      {collapsed && (
        <TimelineItem
          marker={
            <span className="flex size-8 items-center justify-center rounded-full border bg-background text-muted-foreground">
              <ChevronsUp className="size-4" />
            </span>
          }
        >
          <Button variant="outline" size="sm" className="mt-1" onClick={() => setShowAll(true)}>
            Show {hiddenCount} earlier replies
          </Button>
        </TimelineItem>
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
