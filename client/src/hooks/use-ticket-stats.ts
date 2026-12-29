import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import type { TicketStats } from "core/schemas/tickets.ts";

// The dashboard's numbers. The sidebar shares them for its open-ticket count.
export function useTicketStats() {
  return useQuery({
    queryKey: ["ticket-stats"],
    queryFn: async () => {
      const { data } = await axios.get<TicketStats>("/api/tickets/stats");
      return data;
    },
  });
}
