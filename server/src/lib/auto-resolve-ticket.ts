import fs from "fs";
import path from "path";
import type { PgBoss } from "pg-boss";
import { generateText } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import prisma from "../db";
import Sentry from "./sentry";

const QUEUE_NAME = "auto-resolve-ticket";

const knowledgeBase = fs.readFileSync(
  path.join(import.meta.dirname, "../../knowledge-base.md"),
  "utf-8"
);

interface AutoResolveJobData {
  ticketId: number;
  subject: string;
  body: string;
  senderName: string;
}

export async function registerAutoResolveWorker(boss: PgBoss): Promise<void> {
  await boss.createQueue(QUEUE_NAME, {
    retryLimit: 3,
    retryDelay: 30,
    retryBackoff: true,
  });

  await boss.work<AutoResolveJobData>(QUEUE_NAME, async (jobs) => {
    const { ticketId, subject, body, senderName } = jobs[0]!.data;
    const firstName = senderName.split(" ")[0];

    // Status changes apply only while the AI owns the ticket (new or
    // processing), so an agent who changed it first is never overwritten.
    // processing too: a retried job finds the ticket where the last one left it.
    const { count } = await prisma.ticket.updateMany({
      where: { id: ticketId, status: { in: ["new", "processing"] } },
      data: { status: "processing" },
    });
    if (count === 0) return;

    let response: string;
    try {
      const { text } = await generateText({
        model: anthropic("claude-haiku-5-5"),
        instructions:
          "You are a friendly and professional support agent for Code with Mosh. " +
          "Use ONLY the following knowledge base to answer the customer's question.\n\n" +
          knowledgeBase +
          "\n\n" +
          "Guidelines for your response:\n" +
          `- Address the customer by their first name: ${firstName}\n` +
          "- Use a warm, professional, and customer-friendly tone\n" +
          "- Format the response clearly with line breaks between paragraphs\n" +
          "- Use bullet points or numbered lists when listing steps or multiple items\n" +
          "- Write plain text: no Markdown such as **bold**, because replies are shown as written\n" +
          "- End with an offer to help further, e.g. 'If you have any other questions, feel free to reach out.'\n" +
          "- Sign off with:\n\nBest regards,\nCode with Mosh Support\n\n" +
          "If the knowledge base does NOT contain enough information to fully resolve the question, " +
          'respond with exactly "ESCALATE" and nothing else.',
        prompt: `Subject: ${subject}\n\nBody: ${body}`,
      });
      response = text.trim();
    } catch (error) {
      // Not retried: an agent takes the ticket instead.
      Sentry.captureException(error, { tags: { queue: QUEUE_NAME, ticketId } });
      console.error(`Auto-resolve AI call failed for ticket ${ticketId}:`, error);
      await prisma.ticket.updateMany({
        where: { id: ticketId, status: "processing" },
        data: { status: "open", assignedToId: null },
      });
      return;
    }

    if (response === "ESCALATE") {
      await prisma.ticket.updateMany({
        where: { id: ticketId, status: "processing" },
        data: { status: "open", assignedToId: null },
      });
    } else {
      // Together, and the reply only if the ticket was still the AI's to resolve.
      try {
        await prisma.$transaction(async (tx) => {
          const { count } = await tx.ticket.updateMany({
            where: { id: ticketId, status: "processing" },
            data: { status: "resolved" },
          });
          if (count === 0) return;
          await tx.reply.create({
            data: {
              body: response,
              senderType: "agent",
              ticketId,
              userId: null,
            },
          });
        });
      } catch (error) {
        Sentry.captureException(error, { tags: { queue: QUEUE_NAME, ticketId } });
        throw error;
      }
    }
  });
}

export async function sendAutoResolveJob(ticket: {
  id: number;
  subject: string;
  body: string;
  senderName: string;
}): Promise<void> {
  const { boss } = await import("./queue");
  await boss.send(QUEUE_NAME, {
    ticketId: ticket.id,
    subject: ticket.subject,
    body: ticket.body,
    senderName: ticket.senderName,
  });
}
