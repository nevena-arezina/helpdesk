import axios from "axios";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import type { DailyTicketVolume } from "core/schemas/tickets.ts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import ErrorAlert from "@/components/ErrorAlert";

// --chart-2, not --chart-1: --chart-1 is too light to read against the card.
const chartConfig = {
  tickets: { label: "Tickets", color: "var(--chart-2)" },
} satisfies ChartConfig;

// The days are UTC dates ("2026-12-29"), so they're shown in UTC too: in the
// viewer's time zone they could slip to the day before.
const dayFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });
const fullDayFormat = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const toDate = (day: string) => new Date(`${day}T00:00:00Z`);

export default function TicketVolumeChart() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["ticket-daily-volume"],
    queryFn: async () => {
      const { data } = await axios.get<DailyTicketVolume>("/api/tickets/stats/daily-volume");
      return data.data;
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tickets per day</CardTitle>
        <CardDescription>
          {data
            ? `${data.reduce((sum, day) => sum + day.tickets, 0).toLocaleString("en")} tickets in the last 30 days`
            : "Last 30 days"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error ? (
          <ErrorAlert error={error} fallback="Failed to load ticket volume" />
        ) : isLoading || !data ? (
          <Skeleton className="h-[300px] w-full" />
        ) : (
          <>
            <ChartContainer config={chartConfig} className="h-[300px] w-full">
              <BarChart accessibilityLayer data={data}>
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  minTickGap={32}
                  tickFormatter={(day: string) => dayFormat.format(toDate(day))}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                  width={32}
                />
                <ChartTooltip
                  cursor={{ fill: "var(--muted)" }}
                  content={
                    <ChartTooltipContent
                      labelFormatter={(_, payload) =>
                        fullDayFormat.format(toDate(payload[0]?.payload.date))
                      }
                    />
                  }
                />
                <Bar
                  dataKey="tickets"
                  fill="var(--color-tickets)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            </ChartContainer>
            {/* The same numbers for screen readers, which can't read the bars. The wrapper
                hides it: sr-only on a table itself doesn't clip its rows. */}
            <div className="sr-only">
            <table>
              <caption>Tickets per day, last 30 days</caption>
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  <th scope="col">Tickets</th>
                </tr>
              </thead>
              <tbody>
                {data.map(({ date, tickets }) => (
                  <tr key={date}>
                    <th scope="row">{fullDayFormat.format(toDate(date))}</th>
                    <td>{tickets}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
