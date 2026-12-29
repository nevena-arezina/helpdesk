import type { ReactNode } from "react";
import { cn } from "cn";

interface TimelineItemProps {
  /** What sits on the line, 32px square: usually an avatar. A dot if left out. */
  marker?: ReactNode;
  /** The last item draws no line down to the next one. */
  last?: boolean;
  className?: string;
  children: ReactNode;
}

// One row of the ticket's conversation timeline: a marker on a vertical line,
// with the content beside it. Rows must be spaced 1rem apart (space-y-4) for
// the line to reach the next marker.
export default function TimelineItem({ marker, last = false, className, children }: TimelineItemProps) {
  return (
    <div className={cn("relative flex gap-3", className)}>
      {!last && (
        <span
          aria-hidden
          className="absolute top-10 -bottom-4 left-4 w-px -translate-x-1/2 bg-border"
        />
      )}
      <div className="mt-1 flex size-8 shrink-0 items-center justify-center">
        {marker ?? <span className="size-2 rounded-full bg-border" />}
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
