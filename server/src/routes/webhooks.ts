import { Router } from "express";
import { inboundEmailSchema } from "core/schemas/tickets.ts";
import { requireWebhookSecret } from "../middleware/require-webhook-secret";
import { validate } from "../lib/validate";
import prisma from "../db";
import { sendClassifyTicketJob } from "../lib/queue";

function stripSubjectPrefixes(subject: string): string {
  return subject.replace(/^(Re:\s*|Fwd:\s*)+/i, "").trim();
}

const router = Router();

router.post("/inbound-email", requireWebhookSecret, async (req, res) => {
  const data = validate(inboundEmailSchema, req.body, res);
  if (!data) return;

  const normalizedSubject = stripSubjectPrefixes(data.subject);

  // A reply to an open ticket from the same sender doesn't open a new one.
  // Its body goes into that ticket's thread as a customer reply instead.
  const existingTicket = await prisma.ticket.findFirst({
    where: {
      senderEmail: data.from,
      status: "open",
      subject: { equals: normalizedSubject, mode: "insensitive" },
    },
  });

  if (existingTicket) {
    await prisma.reply.create({
      data: {
        body: data.body,
        bodyHtml: data.bodyHtml ?? null,
        senderType: "customer",
        ticketId: existingTicket.id,
      },
    });
    res.status(200).json({ ticket: existingTicket });
    return;
  }

  const ticket = await prisma.ticket.create({
    data: {
      subject: normalizedSubject,
      body: data.body,
      bodyHtml: data.bodyHtml ?? null,
      senderName: data.fromName,
      senderEmail: data.from,
    },
  });

  res.status(201).json({ ticket });

  // Queued after responding: a worker fills in the category later, retrying if it fails.
  sendClassifyTicketJob(ticket).catch((error) =>
    console.error(`Failed to queue classification for ticket ${ticket.id}:`, error),
  );
});

export default router;
