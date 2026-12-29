import { Search, X } from "lucide-react";
import {
  categoryLabel,
  ticketCategories,
  type TicketCategory,
} from "core/constants/ticket-category.ts";
import { agentTicketStatuses, statusLabel, type AgentTicketStatus } from "core/constants/ticket-status.ts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { hasFilters, type TicketFilters } from "@/lib/ticket-filters";


// null is "show all", so clearing a filter leaves it out of the request.
const statusItems: { value: AgentTicketStatus | null; label: string }[] = [
  { value: null, label: "All statuses" },
  ...agentTicketStatuses.map((status) => ({ value: status, label: statusLabel[status] })),
];

const categoryItems: { value: TicketCategory | null; label: string }[] = [
  { value: null, label: "All categories" },
  ...ticketCategories.map((category) => ({ value: category, label: categoryLabel[category] })),
];

interface TicketsFiltersProps {
  filters: TicketFilters;
  onChange: (filters: TicketFilters) => void;
}

export default function TicketsFilters({ filters, onChange }: TicketsFiltersProps) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <div className="relative w-full sm:w-72">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          placeholder="Search subject or sender..."
          aria-label="Search tickets"
          className="pl-8"
          value={filters.search ?? ""}
          onChange={(e) => onChange({ ...filters, search: e.target.value || undefined })}
        />
      </div>

      <Select
        items={statusItems}
        value={filters.status ?? null}
        onValueChange={(status) => onChange({ ...filters, status: status ?? undefined })}
      >
        <SelectTrigger className="w-40" aria-label="Filter by status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {statusItems.map((item) => (
            <SelectItem key={item.label} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        items={categoryItems}
        value={filters.category ?? null}
        onValueChange={(category) => onChange({ ...filters, category: category ?? undefined })}
      >
        <SelectTrigger className="w-48" aria-label="Filter by category">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {categoryItems.map((item) => (
            <SelectItem key={item.label} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {hasFilters(filters) && (
        <Button variant="ghost" onClick={() => onChange({})}>
          <X />
          Clear filters
        </Button>
      )}
    </div>
  );
}
