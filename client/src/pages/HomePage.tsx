import type { ReactNode } from "react";
import { Link } from "react-router";
import type { TicketStats } from "core/schemas/tickets.ts";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import ErrorAlert from "@/components/ErrorAlert";
import PageHeader from "@/components/PageHeader";
import { useTicketStats } from "@/hooks/use-ticket-stats";
import { formatDuration } from "@/lib/format";
import { cn } from "cn";
import TicketVolumeChart from "./TicketVolumeChart";

const count = (n: number) => n.toLocaleString("en");

interface StatProps {
  title: string;
  // What the number counts, in a few words.
  caption: string;
  value: string | undefined;
  /** The AI's numbers are set in its amber. */
  ai?: boolean;
  size?: "default" | "lg";
  className?: string;
  children?: ReactNode;
}

function Stat({ title, caption, value, ai, size = "default", className, children }: StatProps) {
  return (
    <div data-slot="stat" className={cn("flex flex-col gap-2 p-5", className)}>
      <dt className="text-sm font-medium text-muted-foreground">{title}</dt>
      <dd className="flex flex-1 flex-col gap-1">
        {value === undefined ? (
          <Skeleton className={size === "lg" ? "h-12 w-24" : "h-8 w-20"} />
        ) : (
          <p
            data-slot="stat-value"
            className={cn(
              "font-display tabular-nums leading-none",
              size === "lg" ? "text-5xl" : "text-[1.75rem]",
              ai && "text-ai-foreground",
            )}
          >
            {value}
          </p>
        )}
        <p className="text-xs text-muted-foreground">{caption}</p>
        {children}
      </dd>
    </div>
  );
}

// How resolved tickets split between the AI and the team, as one bar.
function ResolutionSplit({ rate }: { rate: number | undefined }) {
  const ai = rate ?? 0;
  const agents = Math.round((100 - ai) * 10) / 10;
  return (
    <div className="space-y-2 pt-3">
      <div
        aria-hidden
        className="flex h-2 overflow-hidden rounded-full bg-muted"
      >
        {rate !== undefined && (
          <>
            <span className="bg-ai" style={{ width: `${ai}%` }} />
            <span className="bg-primary" style={{ width: `${agents}%` }} />
          </>
        )}
      </div>
      {rate !== undefined && (
        <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-xs bg-ai" />
            AI {ai}%
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-xs bg-primary" />
            Agents {agents}%
          </span>
        </div>
      )}
    </div>
  );
}

export default function HomePage() {
  const { data: stats, error } = useTicketStats();
  const value = (fn: (s: TicketStats) => string) => (stats ? fn(stats) : undefined);

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="How support is going across all tickets." />
      {error ? (
        <ErrorAlert error={error} fallback="Failed to load dashboard stats" />
      ) : (
        // The queue comes first and largest: it's what's waiting on the team.
        <dl className="grid overflow-hidden rounded-xl border lg:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]">
          <Stat
            title="Open tickets"
            caption="Waiting for an agent"
            value={value((s) => count(s.openTickets))}
            size="lg"
            className="bg-agent-soft/60 lg:border-r"
          >
            <div className="mt-auto pt-6">
              <Link to="/tickets" className={buttonVariants()}>
                View tickets
              </Link>
            </div>
          </Stat>
          <div className="grid border-t sm:grid-cols-3 lg:border-t-0">
            <Stat
              title="Total tickets"
              caption="Open, resolved and closed"
              value={value((s) => count(s.totalTickets))}
              className="border-b sm:border-r"
            />
            <Stat
              title="Resolved by AI"
              caption="Answered without an agent"
              value={value((s) => count(s.resolvedByAI))}
              ai
              className="border-b sm:border-r"
            />
            <Stat
              title="Avg. resolution time"
              caption="From arrival to resolved"
              value={value((s) => formatDuration(s.avgResolutionTime))}
              className="border-b"
            />
            <Stat
              title="AI resolution rate"
              caption="Of all resolved tickets"
              value={value((s) => `${s.aiResolutionRate}%`)}
              ai
              className="sm:col-span-3"
            >
              <ResolutionSplit rate={stats?.aiResolutionRate} />
            </Stat>
          </div>
        </dl>
      )}
      <TicketVolumeChart />
    </div>
  );
}
