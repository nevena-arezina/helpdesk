import { useId } from "react";
import { Link, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { AlertCircle, ArrowLeft } from "lucide-react";
import {
  categoryLabel,
  ticketCategories,
  type TicketCategory,
} from "core/constants/ticket-category.ts";
import { statusLabel, ticketStatuses, type TicketStatus } from "core/constants/ticket-status.ts";
import type { UpdateTicketInput } from "core/schemas/tickets.ts";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Card,
  CardContent,
  CardDescription,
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
import { formatDateTime, initials } from "@/lib/format";

export interface TicketDetail {
  id: number;
  subject: string;
  body: string;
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
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>
            {axios.isAxiosError(error) && error.response?.status === 404
              ? "Ticket not found"
              : "Failed to load ticket"}
          </AlertDescription>
        </Alert>
      )}

      {ticket && (
        <>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight break-words">
              {ticket.subject}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Ticket #{ticket.id} · Opened {formatDateTime(ticket.createdAt)}
            </p>
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <Card>
              <CardHeader className="flex flex-row items-center gap-3">
                <Avatar>
                  <AvatarFallback className="text-xs font-medium">
                    {initials(ticket.senderName)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <CardTitle className="truncate">{ticket.senderName}</CardTitle>
                  <CardDescription className="truncate">{ticket.senderEmail}</CardDescription>
                </div>
              </CardHeader>
              <Separator />
              <CardContent>
                {/* Plain text only: email HTML from outside senders isn't trusted. */}
                <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                  {ticket.body}
                </p>
              </CardContent>
            </Card>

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
                  {update.error && (
                    <p role="alert" className="text-sm text-destructive">
                      {(axios.isAxiosError(update.error) &&
                        update.error.response?.data?.error) ||
                        "Failed to update ticket"}
                    </p>
                  )}
                  <Separator />
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">Last updated</dt>
                    <dd>{formatDateTime(ticket.updatedAt)}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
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
