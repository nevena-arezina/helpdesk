import { useState } from "react";
import type { TicketFilters } from "@/lib/ticket-filters";
import PageHeader from "@/components/PageHeader";
import TicketsFilters from "./TicketsFilters";
import TicketsTable from "./TicketsTable";

export default function TicketsPage() {
  const [filters, setFilters] = useState<TicketFilters>({});

  return (
    <div>
      <PageHeader title="Tickets" description="Support requests sent to your support address." />
      <TicketsFilters filters={filters} onChange={setFilters} />
      <TicketsTable filters={filters} onClearFilters={() => setFilters({})} />
    </div>
  );
}
