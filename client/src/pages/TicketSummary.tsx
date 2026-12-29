import { useMutation } from "@tanstack/react-query";
import axios from "axios";
import { Sparkles } from "lucide-react";
import type { TicketSummary as TicketSummaryResponse } from "core/schemas/tickets.ts";
import ErrorAlert from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface TicketSummaryProps {
  ticketId: number;
}

// A sidebar card that summarizes the ticket and its replies with AI. Summaries
// are never saved: every click generates a fresh one from the current thread.
export default function TicketSummary({ ticketId }: TicketSummaryProps) {
  const summarize = useMutation({
    mutationFn: async () => {
      const { data } = await axios.post<TicketSummaryResponse>(`/api/tickets/${ticketId}/summary`);
      return data.summary;
    },
  });

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" />
          AI Summary
        </CardTitle>
        <CardAction>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={summarize.isPending}
            onClick={() => summarize.mutate()}
          >
            <Sparkles />
            {summarize.isPending ? "Summarizing..." : "Summarize"}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent aria-live="polite" aria-busy={summarize.isPending} className="space-y-3">
        <ErrorAlert error={summarize.error} fallback="Failed to summarize ticket" />
        {summarize.isPending ? (
          <div className="space-y-2" aria-label="Generating summary">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : summarize.data ? (
          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
            {summarize.data}
          </p>
        ) : (
          !summarize.error && (
            <p className="text-sm text-muted-foreground">
              Get a quick overview of the ticket and its replies.
            </p>
          )
        )}
      </CardContent>
    </Card>
  );
}
