import { useMutation } from "@tanstack/react-query";
import axios from "axios";
import { RefreshCw, Sparkles } from "lucide-react";
import type { TicketSummary as TicketSummaryResponse } from "core/schemas/tickets.ts";
import ErrorAlert from "@/components/ErrorAlert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "cn";

interface TicketSummaryProps {
  ticketId: number;
}

// Summarizes the ticket and its replies with AI. Until asked, it's a single
// button: the card only appears once there's a summary, or one on the way.
// Summaries are never saved: each one is generated fresh from the current thread.
export default function TicketSummary({ ticketId }: TicketSummaryProps) {
  const summarize = useMutation({
    mutationFn: async () => {
      const { data } = await axios.post<TicketSummaryResponse>(`/api/tickets/${ticketId}/summary`);
      return data.summary;
    },
  });

  if (summarize.isIdle) {
    return (
      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={() => summarize.mutate()}
      >
        <Sparkles className="text-ai" />
        Summarize with AI
      </Button>
    );
  }

  return (
    <Card size="sm" className="bg-ai-soft/60 ring-ai/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-ai-foreground">
          <Sparkles className="size-4" />
          AI Summary
        </CardTitle>
        <CardAction>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Regenerate summary"
                  disabled={summarize.isPending}
                  onClick={() => summarize.mutate()}
                />
              }
            >
              <RefreshCw className={cn(summarize.isPending && "animate-spin")} />
            </TooltipTrigger>
            <TooltipContent>Regenerate</TooltipContent>
          </Tooltip>
        </CardAction>
      </CardHeader>
      <CardContent aria-live="polite" aria-busy={summarize.isPending}>
        {summarize.isPending ? (
          <div className="space-y-2" aria-label="Generating summary">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : summarize.isError ? (
          <ErrorAlert error={summarize.error} fallback="Failed to summarize ticket" />
        ) : (
          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
            {summarize.data}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
