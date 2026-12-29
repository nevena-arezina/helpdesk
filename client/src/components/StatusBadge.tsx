import { statusLabel, type TicketStatus } from "core/constants/ticket-status.ts";
import { cn } from "cn";

// Open is the one that needs someone, so it's the only solid chip. Resolved is
// a soft tint; closed stays neutral, since nothing more happens to it.
const chipColor: Record<TicketStatus, string> = {
  new: "border-border bg-background text-muted-foreground",
  processing: "border-ai/25 bg-ai-soft text-ai-foreground",
  open: "border-primary bg-primary text-primary-foreground",
  resolved: "border-success/20 bg-success-soft text-success",
  closed: "border-border bg-muted text-muted-foreground",
};

const dotColor: Record<TicketStatus, string> = {
  new: "bg-muted-foreground",
  processing: "bg-ai",
  open: "bg-primary-foreground",
  resolved: "bg-success",
  closed: "bg-transparent ring-1 ring-inset ring-muted-foreground",
};

export default function StatusBadge({ status }: { status: TicketStatus }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md border px-2 text-xs font-medium whitespace-nowrap",
        chipColor[status],
      )}
    >
      <span aria-hidden className={cn("size-1.5 rounded-full", dotColor[status])} />
      {statusLabel[status]}
    </span>
  );
}
