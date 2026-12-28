import { useState } from "react";
import type { TicketFilters } from "@/lib/ticket-filters";
import TicketsFilters from "./TicketsFilters";
import TicketsTable from "./TicketsTable";

export default function TicketsPage() {
  const [filters, setFilters] = useState<TicketFilters>({});

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Tickets</h1>
        <p className="text-sm text-muted-foreground">
          Support requests sent to your support address.
        </p>
      </div>
      <TicketsFilters filters={filters} onChange={setFilters} />
      <TicketsTable filters={filters} onClearFilters={() => setFilters({})} />
    </div>
  );
}
