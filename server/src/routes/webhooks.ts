import { Router } from "express";
import { inboundEmailSchema } from "core/schemas/tickets.ts";
import { requireWebhookSecret } from "../middleware/require-webhook-secret";
import { validate } from "../lib/validate";
import prisma from "../db";
import { sendClassifyJob } from "../lib/classify-ticket";
import { sendAutoResolveJob } from "../lib/auto-resolve-ticket";
import { AI_AGENT_ID } from "core/constants/ai-agent.ts";

function stripSubjectPrefixes(subject: string): string {
  return subject.replace(/^(Re:\s*|Fwd:\s*)+/i, "").trim();
}

const router = Router();

router.post("/inbound-email", requireWebhookSecret, async (req, res) => {
  const data = validate(inboundEmailSchema, req.body, res);
  if (!data) return;

  const normalizedSubject = stripSubjectPrefixes(data.subject);

  // A reply to an unresolved ticket from the same sender doesn't open a new
  // one, even while the AI is still working on it. Its body goes into that
  // ticket's thread as a customer reply instead.
  const existingTicket = await prisma.ticket.findFirst({
    where: {
      senderEmail: data.from,
      status: { notIn: ["resolved", "closed"] },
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
      // The AI owns it until it resolves it or hands it to an agent.
      assignedToId: AI_AGENT_ID,
    },
  });

  res.status(201).json({ ticket });

  // Queued after responding: workers fill in the category, and try to answer
  // the ticket from the knowledge base, later.
  sendClassifyJob(ticket).catch((error) =>
    console.error(`Failed to enqueue classify job for ticket ${ticket.id}:`, error),
  );
  sendAutoResolveJob(ticket).catch((error) =>
    console.error(`Failed to enqueue auto-resolve job for ticket ${ticket.id}:`, error),
  );
});

export default router;
