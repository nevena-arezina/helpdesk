import { Link, useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { AlertCircle, ArrowLeft } from "lucide-react";
import type { TicketCategory } from "core/constants/ticket-category.ts";
import { statusVariant, type TicketStatus } from "core/constants/ticket-status.ts";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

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

const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

export const formatDateTime = (iso: string) => dateTimeFormat.format(new Date(iso));

export default function TicketDetailPage() {
  const { id } = useParams<{ id: string }>();

  const { data: ticket, isLoading, error } = useQuery({
    queryKey: ["ticket", id],
    queryFn: async () => {
      const { data } = await axios.get<TicketDetail>(`/api/tickets/${id}`);
      return data;
    },
  });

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
        <div className="space-y-4" aria-label="Loading ticket">
          <Skeleton className="h-8 w-96 max-w-full" />
          <div className="flex gap-2">
            <Skeleton className="h-5 w-16 rounded-full" />
            <Skeleton className="h-5 w-24 rounded-full" />
          </div>
          <Skeleton className="h-40 w-full" />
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
            <h1 className="text-2xl font-semibold tracking-tight">{ticket.subject}</h1>
            <div className="mt-2 flex items-center gap-2">
              <Badge variant={statusVariant[ticket.status]} className="capitalize">
                {ticket.status}
              </Badge>
              {ticket.category && (
                <Badge variant="secondary" className="capitalize">
                  {ticket.category.replace(/_/g, " ")}
                </Badge>
              )}
            </div>
          </div>

          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">From</dt>
              <dd>
                {ticket.senderName} ({ticket.senderEmail})
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Assigned to</dt>
              <dd>{ticket.assignedTo?.name ?? "Unassigned"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Created</dt>
              <dd>{formatDateTime(ticket.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Updated</dt>
              <dd>{formatDateTime(ticket.updatedAt)}</dd>
            </div>
          </dl>

          <Card>
            <CardHeader>
              <CardTitle>Message</CardTitle>
              <CardDescription>From {ticket.senderName}</CardDescription>
            </CardHeader>
            <CardContent>
              {/* Plain text only: email HTML from outside senders isn't trusted. */}
              <p className="whitespace-pre-wrap break-words">{ticket.body}</p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
