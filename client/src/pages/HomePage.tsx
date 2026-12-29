import axios from "axios";
import { useQuery } from "@tanstack/react-query";
import { Clock, Inbox, type LucideIcon, Percent, Sparkles, Ticket } from "lucide-react";
import type { TicketStats } from "core/schemas/tickets.ts";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import ErrorAlert from "@/components/ErrorAlert";
import { formatDuration } from "@/lib/format";
import TicketVolumeChart from "./TicketVolumeChart";

interface Stat {
  title: string;
  // What the number counts, in a few words.
  caption: string;
  icon: LucideIcon;
  value: (stats: TicketStats) => string;
}

const count = (n: number) => n.toLocaleString("en");

const statCards: Stat[] = [
  {
    title: "Total tickets",
    caption: "Open, resolved and closed",
    icon: Ticket,
    value: (s) => count(s.totalTickets),
  },
  {
    title: "Open tickets",
    caption: "Waiting for an agent",
    icon: Inbox,
    value: (s) => count(s.openTickets),
  },
  {
    title: "Resolved by AI",
    caption: "Answered without an agent",
    icon: Sparkles,
    value: (s) => count(s.resolvedByAI),
  },
  {
    title: "AI resolution rate",
    caption: "Of all resolved tickets",
    icon: Percent,
    value: (s) => `${s.aiResolutionRate}%`,
  },
  {
    title: "Avg. resolution time",
    caption: "From arrival to resolved",
    icon: Clock,
    value: (s) => formatDuration(s.avgResolutionTime),
  },
];

export default function HomePage() {
  const { data: stats, isLoading, error } = useQuery({
    queryKey: ["ticket-stats"],
    queryFn: async () => {
      const { data } = await axios.get<TicketStats>("/api/tickets/stats");
      return data;
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">How support is going across all tickets.</p>
      </div>
      {error ? (
        <ErrorAlert error={error} fallback="Failed to load dashboard stats" />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {statCards.map(({ title, caption, icon: Icon, value }) => (
            <Card key={title}>
              <CardHeader>
                <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
                <CardAction>
                  <div className="flex size-8 items-center justify-center rounded-lg bg-muted">
                    <Icon className="size-4 text-muted-foreground" aria-hidden />
                  </div>
                </CardAction>
              </CardHeader>
              <CardContent className="space-y-1">
                {isLoading || !stats ? (
                  <Skeleton className="h-9 w-20" />
                ) : (
                  <p className="text-3xl font-semibold tracking-tight">{value(stats)}</p>
                )}
                <p className="text-xs text-muted-foreground">{caption}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <TicketVolumeChart />
    </div>
  );
}
