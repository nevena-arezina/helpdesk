import type { PgBoss } from "pg-boss";
import prisma from "../db";
import { classifyTicket } from "./ai";
import Sentry from "./sentry";

const QUEUE_NAME = "classify-ticket";

interface ClassifyJobData {
  ticketId: number;
  subject: string;
  body: string;
}

export async function registerClassifyWorker(boss: PgBoss): Promise<void> {
  // A failed attempt is retried 3 times, 30 seconds apart at first and longer each time.
  await boss.createQueue(QUEUE_NAME, {
    retryLimit: 3,
    retryDelay: 30,
    retryBackoff: true,
  });

  // Throws when the model or saving fails, to have pg-boss retry the job.
  await boss.work<ClassifyJobData>(QUEUE_NAME, async (jobs) => {
    const { ticketId, subject, body } = jobs[0]!.data;

    try {
      const category = await classifyTicket({ subject, body });

      await prisma.ticket.update({
        where: { id: ticketId },
        data: { category },
      });
    } catch (error) {
      Sentry.captureException(error, { tags: { queue: QUEUE_NAME, ticketId } });
      throw error;
    }
  });
}

export async function sendClassifyJob(ticket: {
  id: number;
  subject: string;
  body: string;
}): Promise<void> {
  // Imported here: queue.ts imports this file to register the worker.
  const { boss } = await import("./queue");
  await boss.send(QUEUE_NAME, {
    ticketId: ticket.id,
    subject: ticket.subject,
    body: ticket.body,
  });
}
