import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { AlertCircle, Inbox } from "lucide-react";
import type { TicketCategory } from "core/constants/ticket-category.ts";
import type { TicketStatus } from "core/constants/ticket-status.ts";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "./UsersTable";

export interface Ticket {
  id: number;
  subject: string;
  status: TicketStatus;
  category: TicketCategory | null;
  senderName: string;
  senderEmail: string;
  createdAt: string;
}

const statusVariant: Record<TicketStatus, "default" | "secondary" | "outline"> = {
  open: "default",
  resolved: "secondary",
  closed: "outline",
};

export default function TicketsTable() {
  // The server returns tickets newest first.
  const { data: tickets, isLoading, error } = useQuery({
    queryKey: ["tickets"],
    queryFn: async () => {
      const { data } = await axios.get<{ tickets: Ticket[] }>("/api/tickets");
      return data.tickets;
    },
  });

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertCircle />
        <AlertDescription>Failed to fetch tickets</AlertDescription>
      </Alert>
    );
  }

  if (tickets?.length === 0) {
    return (
      <Card>
        <CardContent>
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Inbox />
              </EmptyMedia>
              <EmptyTitle>No tickets yet</EmptyTitle>
              <EmptyDescription>
                Emails sent to your support address will show up here.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>All tickets</CardTitle>
        <CardDescription>
          {isLoading ? (
            <Skeleton className="h-4 w-16" />
          ) : (
            `${tickets?.length} ${tickets?.length === 1 ? "ticket" : "tickets"}`
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">Subject</TableHead>
              <TableHead>Sender</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Category</TableHead>
              <TableHead className="pr-6">Created</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading
              ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell className="pl-6"><Skeleton className="h-4 w-48" /></TableCell>
                    <TableCell>
                      <div className="space-y-1.5">
                        <Skeleton className="h-4 w-28" />
                        <Skeleton className="h-3 w-40" />
                      </div>
                    </TableCell>
                    <TableCell><Skeleton className="h-5 w-16 rounded-full" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-24 rounded-full" /></TableCell>
                    <TableCell className="pr-6"><Skeleton className="h-4 w-24" /></TableCell>
                  </TableRow>
                ))
              : tickets?.map((ticket) => (
                  <TableRow key={ticket.id}>
                    <TableCell className="max-w-80 truncate pl-6 font-medium">
                      {ticket.subject}
                    </TableCell>
                    <TableCell>
                      <div className="truncate">{ticket.senderName}</div>
                      <div className="truncate text-sm text-muted-foreground">
                        {ticket.senderEmail}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusVariant[ticket.status]} className="capitalize">
                        {ticket.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {ticket.category ? (
                        <Badge variant="secondary" className="capitalize">
                          {ticket.category.replace(/_/g, " ")}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="pr-6 text-muted-foreground">
                      {formatDate(ticket.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
