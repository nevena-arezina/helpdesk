import { useId } from "react";
import { Link, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { ArrowLeft, Mail } from "lucide-react";
import {
  categoryLabel,
  ticketCategories,
  type TicketCategory,
} from "core/constants/ticket-category.ts";
import {
  agentTicketStatuses,
  statusLabel,
  type AgentTicketStatus,
  type TicketStatus,
} from "core/constants/ticket-status.ts";
import type { UpdateTicketInput } from "core/schemas/tickets.ts";
import ErrorAlert from "@/components/ErrorAlert";
import RelativeTime from "@/components/RelativeTime";
import StatusBadge from "@/components/StatusBadge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useReplies } from "@/hooks/use-replies";
import { useSession } from "@/lib/auth-client";
import { formatDateTime, initials } from "@/lib/format";
import ReplyForm from "./ReplyForm";
import ReplyThread from "./ReplyThread";
import TicketMessage from "./TicketMessage";
import TicketSummary from "./TicketSummary";
import TimelineItem from "./TimelineItem";

export interface TicketDetail {
  id: number;
  subject: string;
  body: string;
  bodyHtml: string | null;
  status: TicketStatus;
  category: TicketCategory | null;
  senderName: string;
  senderEmail: string;
  assignedTo: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface Agent {
  id: string;
  name: string;
}

export default function TicketDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const { data: ticket, isLoading, error } = useQuery({
    queryKey: ["ticket", id],
    queryFn: async () => {
      const { data } = await axios.get<TicketDetail>(`/api/tickets/${id}`);
      return data;
    },
  });

  const { data: agents } = useQuery({
    queryKey: ["agents"],
    queryFn: async () => {
      const { data } = await axios.get<{ agents: Agent[] }>("/api/agents");
      return data.agents;
    },
  });

  // Sends only the field that changed.
  const update = useMutation({
    mutationFn: async (changes: UpdateTicketInput) => {
      const { data } = await axios.patch<TicketDetail>(`/api/tickets/${id}`, changes);
      return data;
    },
    onSuccess: (updated) => {
      // The response is the updated ticket, so no refetch is needed here.
      queryClient.setQueryData(["ticket", id], updated);
      // The list shows status and category, so it's out of date now.
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
      // So do the dashboard's numbers and the sidebar's open count.
      queryClient.invalidateQueries({ queryKey: ["ticket-stats"] });
    },
  });

  // Agents can't set new or processing: those are the AI's.
  const statusItems = agentTicketStatuses.map((status) => ({
    value: status,
    label: statusLabel[status],
  }));

  // null is "None": the ticket hasn't been categorised yet.
  const categoryItems: { value: TicketCategory | null; label: string }[] = [
    { value: null, label: "None" },
    ...ticketCategories.map((category) => ({ value: category, label: categoryLabel[category] })),
  ];

  // null is "Unassigned". Deleted users never appear: deleting a user
  // unassigns their tickets. The AI isn't in the agents list, so a ticket it
  // resolved lists it as its current assignee only.
  const assignee = ticket?.assignedTo;
  const agentItems: { value: string | null; label: string }[] = [
    { value: null, label: "Unassigned" },
    ...(agents ?? []).map((agent) => ({ value: agent.id, label: agent.name })),
    ...(assignee && agents && !agents.some((agent) => agent.id === assignee.id)
      ? [{ value: assignee.id, label: assignee.name }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <Link
        to="/tickets"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to tickets
      </Link>

      {isLoading && <TicketDetailSkeleton />}

      {error && (
        <ErrorAlert
          message={
            axios.isAxiosError(error) && error.response?.status === 404
              ? "Ticket not found"
              : "Failed to load ticket"
          }
        />
      )}

      {ticket && (
        <>
          <div className="space-y-3 border-b pb-6">
            <h1 className="font-display text-[1.75rem] leading-tight break-words">
              {ticket.subject}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
              <StatusBadge status={ticket.status} />
              {ticket.category && (
                <Badge variant="outline" className="h-6 rounded-md">
                  {categoryLabel[ticket.category]}
                </Badge>
              )}
              <span className="tabular-nums">Ticket #{ticket.id}</span>
              <MetaDivider />
              <span>
                Opened <RelativeTime date={ticket.createdAt} />
              </span>
              <ReplyCount ticketId={ticket.id} />
            </div>
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <section className="min-w-0 space-y-4" aria-labelledby="replies-heading">
              <h2 id="replies-heading" className="sr-only">
                Replies
              </h2>
              <TicketMessage
                name={ticket.senderName}
                senderType="customer"
                createdAt={ticket.createdAt}
                body={ticket.body}
                bodyHtml={ticket.bodyHtml}
              />
              <ReplyThread ticketId={ticket.id} senderName={ticket.senderName} />
              <TimelineItem marker={<CurrentUserAvatar />} last>
                <ReplyForm ticketId={ticket.id} senderName={ticket.senderName} />
              </TimelineItem>
            </section>

            {/* Stretches to the thread's height so Details and Customer can stay in view while it
                scrolls. The summary, which can be long, scrolls away above them. */}
            <aside className="space-y-4 self-stretch">
              <TicketSummary ticketId={ticket.id} />

              <div className="space-y-4 lg:sticky lg:top-6">
                <Card size="sm">
                  <CardHeader>
                    <CardTitle>Details</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <dl className="space-y-4 text-sm">
                      <DetailSelect
                        label="Status"
                        items={statusItems}
                        // Agents only ever open tickets the AI is done with.
                        value={ticket.status as AgentTicketStatus}
                        onChange={(status) => status && update.mutate({ status })}
                        disabled={update.isPending}
                      />
                      <DetailSelect
                        label="Category"
                        items={categoryItems}
                        value={ticket.category}
                        onChange={(category) => update.mutate({ category })}
                        disabled={update.isPending}
                      />
                      <DetailSelect
                        label="Assigned to"
                        items={agentItems}
                        value={ticket.assignedTo?.id ?? null}
                        onChange={(assignedToId) => update.mutate({ assignedToId })}
                        disabled={update.isPending}
                      />
                      <ErrorAlert error={update.error} fallback="Failed to update ticket" />
                      <Separator />
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-muted-foreground">Last updated</dt>
                        <dd>{formatDateTime(ticket.updatedAt)}</dd>
                      </div>
                    </dl>
                  </CardContent>
                </Card>

                <Card size="sm" role="region" aria-labelledby="customer-heading">
                  <CardHeader>
                    <CardTitle id="customer-heading">Customer</CardTitle>
                  </CardHeader>
                  <CardContent className="flex items-center gap-3">
                    <Avatar size="lg">
                      <AvatarFallback className="font-medium">
                        {initials(ticket.senderName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="font-medium break-words">{ticket.senderName}</p>
                      <a
                        href={`mailto:${ticket.senderEmail}`}
                        className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
                      >
                        <Mail className="size-3.5 shrink-0" />
                        <span className="truncate">{ticket.senderEmail}</span>
                      </a>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

// The page's layout while the ticket loads: header, conversation timeline and sidebar cards.
function TicketDetailSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading ticket">
      <div className="space-y-2">
        <Skeleton className="h-8 w-96 max-w-full" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-12 rounded-full" />
          <Skeleton className="h-5 w-28 rounded-full" />
          <Skeleton className="h-4 w-48" />
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <TimelineItem marker={<Skeleton className="size-8 rounded-full" />}>
            <Card size="sm">
              <CardHeader className="flex flex-row items-center gap-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="ml-auto h-3 w-16" />
              </CardHeader>
              <CardContent className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </CardContent>
            </Card>
          </TimelineItem>
          <TimelineItem marker={<Skeleton className="size-8 rounded-full" />}>
            <Skeleton className="h-14 rounded-xl" />
          </TimelineItem>
          <TimelineItem marker={<Skeleton className="size-8 rounded-full" />} last>
            <Card>
              <CardContent className="space-y-3">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-24" />
                <div className="flex justify-end gap-3">
                  <Skeleton className="h-8 w-20" />
                  <Skeleton className="h-8 w-16" />
                </div>
              </CardContent>
            </Card>
          </TimelineItem>
        </div>

        <div className="space-y-4">
          <Skeleton className="h-8 w-full" />
          <Card size="sm">
            <CardHeader>
              <Skeleton className="h-4 w-16" />
            </CardHeader>
            <CardContent className="space-y-4">
              {[1, 2, 3].map((key) => (
                <div key={key} className="space-y-1.5">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ))}
              <Separator />
              <div className="flex justify-between">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-28" />
              </div>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardHeader>
              <Skeleton className="h-4 w-20" />
            </CardHeader>
            <CardContent className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-40" />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

// A thin rule between items in the header's meta line.
function MetaDivider() {
  return <span aria-hidden className="h-3.5 w-px bg-border" />;
}

// "3 replies" in the header, once the replies have loaded.
function ReplyCount({ ticketId }: { ticketId: number }) {
  const { data: replies } = useReplies(ticketId);
  if (!replies) return null;
  return (
    <>
      <MetaDivider />
      <span>
        {replies.length} {replies.length === 1 ? "reply" : "replies"}
      </span>
    </>
  );
}

// Ends the timeline at the reply form: the signed-in agent is the one replying.
function CurrentUserAvatar() {
  const { data: session } = useSession();
  return (
    <Avatar>
      <AvatarFallback className="bg-agent-soft text-xs font-medium text-primary">
        {session ? initials(session.user.name) : null}
      </AvatarFallback>
    </Avatar>
  );
}

interface DetailSelectProps<T extends string | null> {
  label: string;
  items: { value: T; label: string }[];
  value: T;
  onChange: (value: T | null) => void;
  disabled?: boolean;
}

// One labelled dropdown row in the Details sidebar.
function DetailSelect<T extends string | null>({
  label,
  items,
  value,
  onChange,
  disabled,
}: DetailSelectProps<T>) {
  const labelId = useId();
  return (
    <div className="space-y-1.5">
      <dt className="text-muted-foreground" id={labelId}>
        {label}
      </dt>
      <dd>
        <Select items={items} value={value} onValueChange={onChange} disabled={disabled}>
          {/* "Unassigned" and "None" are real choices, not placeholder text. */}
          <SelectTrigger
            className="w-full data-placeholder:text-foreground"
            aria-labelledby={labelId}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.value ?? "none"} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </dd>
    </div>
  );
}
