// new and processing are system-managed: the AI is still working on the ticket.
export const ticketStatuses = ["new", "processing", "open", "resolved", "closed"] as const;

export type TicketStatus = (typeof ticketStatuses)[number];

// The statuses agents see, filter by and set. They never see new or processing tickets.
export const agentTicketStatuses = ["open", "resolved", "closed"] as const;

export type AgentTicketStatus = (typeof agentTicketStatuses)[number];

export const statusVariant: Record<TicketStatus, "default" | "secondary" | "outline"> = {
  new: "outline",
  processing: "outline",
  open: "default",
  resolved: "secondary",
  closed: "outline",
};

export const statusLabel: Record<TicketStatus, string> = {
  new: "New",
  processing: "Processing",
  open: "Open",
  resolved: "Resolved",
  closed: "Closed",
};
