import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  createColumnHelper,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type PaginationState,
  type SortingState,
} from "@tanstack/react-table";
import axios from "axios";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Inbox,
  SearchX,
} from "lucide-react";
import type { TicketCategory } from "core/constants/ticket-category.ts";
import type { TicketStatus } from "core/constants/ticket-status.ts";
import type { TicketListQuery, TicketListResponse } from "core/schemas/tickets.ts";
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
  EmptyContent,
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
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { hasFilters, type TicketFilters } from "./TicketsFilters";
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
const features = tableFeatures({ rowSortingFeature, rowPaginationFeature });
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

export const PAGE_SIZE = 10;
const firstPage: PaginationState = { pageIndex: 0, pageSize: PAGE_SIZE };

// "Showing 11–20 of 95" for the current page.
export function pageRange({ pageIndex, pageSize }: PaginationState, total: number) {
  const from = pageIndex * pageSize + 1;
  const to = Math.min((pageIndex + 1) * pageSize, total);
  return `Showing ${from}–${to} of ${total}`;
}

interface TicketsTableProps {
  filters?: TicketFilters;
  onClearFilters?: () => void;
}

export default function TicketsTable({ filters = {}, onClearFilters }: TicketsTableProps) {
  const [sorting, setSorting] = useState<SortingState>([
    { id: "createdAt", desc: true },
  ]);
  const [pagination, setPagination] = useState<PaginationState>(firstPage);

  // Wait for a pause in typing before searching, rather than on every key.
  const search = useDebouncedValue(filters.search?.trim() || undefined, 300);

  // A new search or filter starts again from the first page. Adjusting state
  // while rendering (rather than in an effect) avoids fetching a stale page.
  const filterKey = JSON.stringify([filters.status, filters.category, search]);
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setPagination(firstPage);
  }

  const params: TicketListQuery = {
    sortBy: (sorting[0]?.id ?? "createdAt") as TicketListQuery["sortBy"],
    sortOrder: sorting[0]?.desc === false ? "asc" : "desc",
    status: filters.status,
    category: filters.category,
    search,
    page: pagination.pageIndex + 1,
    pageSize: pagination.pageSize,
  };

  const { data, isLoading, error } = useQuery({
    queryKey: ["tickets", params],
    queryFn: async () => {
      const { data } = await axios.get<TicketListResponse<Ticket>>("/api/tickets", {
        params,
      });
      return data;
    },
    // Keep showing the current rows while the next page or order loads.
    placeholderData: keepPreviousData,
  });

  const tickets = data?.tickets;
  const total = data?.total ?? 0;

  // The server sorts and pages; the table tracks the sort and page and
  // works out the page count from the total.
  const table = useTable({
    features,
    columns,
    data: tickets ?? emptyTickets,
    rowCount: total,
    state: { sorting, pagination },
    onSortingChange: (updater) => {
      setSorting(updater);
      setPagination(firstPage);
    },
    onPaginationChange: setPagination,
    manualSorting: true,
    manualPagination: true,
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

  if (data && total === 0) {
    const isFiltered = hasFilters(filters);
    return (
      <Card>
        <CardContent>
          {isFiltered ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchX />
                </EmptyMedia>
                <EmptyTitle>No matching tickets</EmptyTitle>
                <EmptyDescription>
                  No tickets match your search or filters. Try something else.
                </EmptyDescription>
              </EmptyHeader>
              {onClearFilters && (
                <EmptyContent>
                  <Button variant="outline" onClick={onClearFilters}>
                    Clear filters
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          ) : (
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
          )}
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
            `${total} ${total === 1 ? "ticket" : "tickets"}`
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
        {total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t px-6 pt-4">
            <p className="text-sm text-muted-foreground">{pageRange(pagination, total)}</p>
            <nav aria-label="Pagination" className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon-sm"
                onClick={() => table.firstPage()}
                disabled={!table.getCanPreviousPage()}
                aria-label="First page"
              >
                <ChevronsLeft />
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
                aria-label="Previous page"
              >
                <ChevronLeft />
              </Button>
              <span className="px-2 text-sm">
                Page {pagination.pageIndex + 1} of {table.getPageCount()}
              </span>
              <Button
                variant="outline"
                size="icon-sm"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
                aria-label="Next page"
              >
                <ChevronRight />
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                onClick={() => table.lastPage()}
                disabled={!table.getCanNextPage()}
                aria-label="Last page"
              >
                <ChevronsRight />
              </Button>
            </nav>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
