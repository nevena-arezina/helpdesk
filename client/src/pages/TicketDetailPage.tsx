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
  statusLabel,
  statusVariant,
  ticketStatuses,
  type TicketStatus,
} from "core/constants/ticket-status.ts";
import type { UpdateTicketInput } from "core/schemas/tickets.ts";
import ErrorAlert from "@/components/ErrorAlert";
import RelativeTime from "@/components/RelativeTime";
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
    },
  });

  const statusItems = ticketStatuses.map((status) => ({
    value: status,
    label: statusLabel[status],
  }));

  // null is "None": the ticket hasn't been categorised yet.
  const categoryItems: { value: TicketCategory | null; label: string }[] = [
    { value: null, label: "None" },
    ...ticketCategories.map((category) => ({ value: category, label: categoryLabel[category] })),
  ];

  // null is "Unassigned". Deleted users never appear: deleting a user
  // unassigns their tickets.
  const agentItems: { value: string | null; label: string }[] = [
    { value: null, label: "Unassigned" },
    ...(agents ?? []).map((agent) => ({ value: agent.id, label: agent.name })),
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

      {isLoading && (
        <div className="space-y-6" aria-label="Loading ticket">
          <div className="space-y-2">
            <Skeleton className="h-8 w-96 max-w-full" />
            <Skeleton className="h-4 w-56" />
          </div>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <Skeleton className="h-64" />
            <Skeleton className="h-64" />
          </div>
        </div>
      )}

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
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight break-words">
              {ticket.subject}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              <Badge variant={statusVariant[ticket.status]}>{statusLabel[ticket.status]}</Badge>
              {ticket.category && (
                <Badge variant="secondary">{categoryLabel[ticket.category]}</Badge>
              )}
              <span>Ticket #{ticket.id}</span>
              <span aria-hidden>·</span>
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
                        value={ticket.status}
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

// "· 3 replies" in the header, once the replies have loaded.
function ReplyCount({ ticketId }: { ticketId: number }) {
  const { data: replies } = useReplies(ticketId);
  if (!replies) return null;
  return (
    <>
      <span aria-hidden>·</span>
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
      <AvatarFallback className="bg-primary text-xs font-medium text-primary-foreground">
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
