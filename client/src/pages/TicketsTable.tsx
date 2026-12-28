import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  createColumnHelper,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type SortingState,
} from "@tanstack/react-table";
import axios from "axios";
import { AlertCircle, ArrowDown, ArrowUp, ArrowUpDown, Inbox } from "lucide-react";
import type { TicketCategory } from "core/constants/ticket-category.ts";
import type { TicketStatus } from "core/constants/ticket-status.ts";
import type { TicketListQuery } from "core/schemas/tickets.ts";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { cn } from "@/lib/utils";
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

// Module scope keeps these stable between renders, as TanStack Table expects.
const features = tableFeatures({ rowSortingFeature });
const column = createColumnHelper<typeof features, Ticket>();

// Column ids match the server's sortBy values (see ticketListQuerySchema).
const columns = column.columns([
  column.accessor("subject", {
    header: "Subject",
    cell: (info) => (
      <div className="max-w-80 truncate font-medium">{info.getValue()}</div>
    ),
  }),
  column.accessor("senderName", {
    header: "Sender",
    cell: (info) => (
      <>
        <div className="truncate">{info.getValue()}</div>
        <div className="truncate text-sm text-muted-foreground">
          {info.row.original.senderEmail}
        </div>
      </>
    ),
  }),
  column.accessor("status", {
    header: "Status",
    cell: (info) => (
      <Badge variant={statusVariant[info.getValue()]} className="capitalize">
        {info.getValue()}
      </Badge>
    ),
  }),
  column.accessor("category", {
    header: "Category",
    cell: (info) => {
      const category = info.getValue();
      return category ? (
        <Badge variant="secondary" className="capitalize">
          {category.replace(/_/g, " ")}
        </Badge>
      ) : (
        <span className="text-muted-foreground">—</span>
      );
    },
  }),
  column.accessor("createdAt", {
    header: "Created",
    cell: (info) => (
      <span className="text-muted-foreground">{formatDate(info.getValue())}</span>
    ),
  }),
]);

const emptyTickets: Ticket[] = [];

// Line the first and last columns up with the card's padding.
const edgePadding = (index: number) =>
  cn(index === 0 && "pl-6", index === columns.length - 1 && "pr-6");

const sortIcons = { asc: ArrowUp, desc: ArrowDown, false: ArrowUpDown };

export default function TicketsTable() {
  const [sorting, setSorting] = useState<SortingState>([
    { id: "createdAt", desc: true },
  ]);

  const params: TicketListQuery = {
    sortBy: (sorting[0]?.id ?? "createdAt") as TicketListQuery["sortBy"],
    sortOrder: sorting[0]?.desc === false ? "asc" : "desc",
  };

  const { data: tickets, isLoading, error } = useQuery({
    queryKey: ["tickets", params],
    queryFn: async () => {
      const { data } = await axios.get<{ tickets: Ticket[] }>("/api/tickets", {
        params,
      });
      return data.tickets;
    },
    // Keep showing the current rows while a new sort order loads.
    placeholderData: keepPreviousData,
  });

  // The server sorts; the table only tracks which column is sorted and how.
  const table = useTable({
    features,
    columns,
    data: tickets ?? emptyTickets,
    state: { sorting },
    onSortingChange: setSorting,
    manualSorting: true,
    enableMultiSort: false,
    enableSortingRemoval: false,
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
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header, i) => {
                  const sorted = header.column.getIsSorted();
                  const SortIcon = sortIcons[sorted || "false"];
                  return (
                    <TableHead
                      key={header.id}
                      className={edgePadding(i)}
                      aria-sort={
                        sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined
                      }
                    >
                      <Button
                        variant="ghost"
                        size="sm"
                        className="-ml-2.5"
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        <table.FlexRender header={header} />
                        <SortIcon className={cn(!sorted && "text-muted-foreground")} />
                      </Button>
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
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
              : table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id}>
                    {row.getAllCells().map((cell, i) => (
                      <TableCell key={cell.id} className={edgePadding(i)}>
                        <table.FlexRender cell={cell} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
