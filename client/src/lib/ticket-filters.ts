import type { TicketListQuery } from "core/schemas/tickets.ts";

export type TicketFilters = Pick<TicketListQuery, "status" | "category" | "search">;

export const hasFilters = ({ status, category, search }: TicketFilters) =>
  Boolean(status || category || search?.trim());
