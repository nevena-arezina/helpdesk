import { PgBoss } from "pg-boss";
import prisma from "../db";
import { classifyTicket } from "./ai";

const CLASSIFY_TICKET = "classify-ticket";

// Keeps its jobs in its own "pgboss" schema, which it creates on start.
const boss = new PgBoss({ connectionString: process.env.DATABASE_URL! });

// Without a listener, an error in pg-boss's background work would crash the server.
boss.on("error", (error) => console.error("Job queue error:", error));

export interface ClassifyTicketJob {
  ticketId: number;
  subject: string;
  body: string;
}

/** Classifies the ticket and saves its category. Throws to have pg-boss retry the job. */
export async function handleClassifyTicketJob({ ticketId, subject, body }: ClassifyTicketJob) {
  const category = await classifyTicket({ subject, body });
  await prisma.ticket.update({ where: { id: ticketId }, data: { category } });
}

export async function startQueue() {
  await boss.start();

  // A failed attempt is retried 3 times, 30 seconds apart at first and longer each time.
  await boss.createQueue(CLASSIFY_TICKET, { retryLimit: 3, retryDelay: 30, retryBackoff: true });
  await boss.work<ClassifyTicketJob>(CLASSIFY_TICKET, async ([job]) => {
    await handleClassifyTicketJob(job!.data);
  });

  console.log("Job queue started");
}

/** Lets running jobs finish, for up to 30 seconds, then disconnects. */
export async function stopQueue() {
  await boss.stop({ graceful: true, timeout: 30_000 });
}

export async function sendClassifyTicketJob(ticket: { id: number; subject: string; body: string }) {
  await boss.send(CLASSIFY_TICKET, {
    ticketId: ticket.id,
    subject: ticket.subject,
    body: ticket.body,
  } satisfies ClassifyTicketJob);
}
