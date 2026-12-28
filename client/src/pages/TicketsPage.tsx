import TicketsTable from "./TicketsTable";

export default function TicketsPage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Tickets</h1>
        <p className="text-sm text-muted-foreground">
          Support requests sent to your support address, newest first.
        </p>
      </div>
      <TicketsTable />
    </div>
  );
}
