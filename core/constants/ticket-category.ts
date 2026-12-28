export const ticketCategories = [
  "general_question",
  "technical_question",
  "refund_request",
] as const;

export type TicketCategory = (typeof ticketCategories)[number];

export const categoryLabel: Record<TicketCategory, string> = {
  general_question: "General question",
  technical_question: "Technical question",
  refund_request: "Refund request",
};
