import { useMutation } from "@tanstack/react-query";
import axios from "axios";
import { Sparkles } from "lucide-react";
import type { TicketSummary as TicketSummaryResponse } from "core/schemas/tickets.ts";
import ErrorAlert from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface TicketSummaryProps {
  ticketId: number;
}

// A button that summarizes the ticket and its replies with AI. Summaries are
// never saved: every click generates a fresh one from the current thread.
export default function TicketSummary({ ticketId }: TicketSummaryProps) {
  const summarize = useMutation({
    mutationFn: async () => {
      const { data } = await axios.post<TicketSummaryResponse>(`/api/tickets/${ticketId}/summary`);
      return data.summary;
    },
  });

  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="outline"
        disabled={summarize.isPending}
        onClick={() => summarize.mutate()}
      >
        <Sparkles />
        {summarize.isPending ? "Summarizing..." : "Summarize"}
      </Button>

      <ErrorAlert error={summarize.error} fallback="Failed to summarize ticket" />

      {(summarize.isPending || summarize.data) && (
        <Card size="sm" className="bg-muted/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="size-4" />
              Summary
            </CardTitle>
          </CardHeader>
          <CardContent aria-live="polite" aria-busy={summarize.isPending}>
            {summarize.isPending ? (
              <div className="space-y-2" aria-label="Generating summary">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ) : (
              <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                {summarize.data}
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
