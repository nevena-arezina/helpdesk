import prisma from "../db";
import { classifyTicket } from "./ai";

interface TicketToClassify {
  id: number;
  subject: string;
  body: string;
}

/**
 * Classifies the ticket and saves its category, without blocking the caller.
 * A failure is logged and leaves the ticket uncategorized.
 */
export function classifyTicketInBackground(ticket: TicketToClassify): void {
  classifyAndSave(ticket).catch((error) =>
    console.error(`Failed to classify ticket ${ticket.id}:`, error),
  );
}

async function classifyAndSave({ id, subject, body }: TicketToClassify) {
  const category = await classifyTicket({ subject, body });
  await prisma.ticket.update({ where: { id }, data: { category } });
}
