import { beforeEach, describe, expect, it, mock } from "bun:test";
import { db } from "../test/setup";

// A stand-in for pg-boss: no database. Records what the queue module asks of it.
const boss = {
  on: mock(),
  start: mock(async () => {}),
  stop: mock(async () => {}),
  createQueue: mock(async () => {}),
  work: mock(async (_name: string, _handler: (jobs: { data: unknown }[]) => Promise<void>) => "worker-1"),
  send: mock(async () => "job-1"),
};
const PgBoss = mock(() => boss);
mock.module("pg-boss", () => ({ PgBoss }));

// The model call has its own tests in ai.test.ts.
const ai = { classifyTicket: mock<(...args: any[]) => Promise<string>>() };
mock.module("./ai", () => ai);

const { handleClassifyTicketJob, sendClassifyTicketJob, startQueue, stopQueue } = await import(
  "./queue"
);

const job = { ticketId: 8, subject: "Charged twice", body: "Please refund the second charge." };

beforeEach(() => {
  ai.classifyTicket.mockReset();
  for (const method of [boss.start, boss.stop, boss.createQueue, boss.work, boss.send]) {
    method.mockClear();
  }
});

describe("job queue", () => {
  it("connects to the app's database and logs pg-boss errors", () => {
    expect(PgBoss).toHaveBeenCalledWith({ connectionString: process.env.DATABASE_URL });
    expect(boss.on).toHaveBeenCalledWith("error", expect.any(Function));
  });

  it("starts pg-boss and the classify-ticket queue, retrying failed jobs with backoff", async () => {
    await startQueue();

    expect(boss.start).toHaveBeenCalled();
    expect(boss.createQueue).toHaveBeenCalledWith("classify-ticket", {
      retryLimit: 3,
      retryDelay: 30,
      retryBackoff: true,
    });
    expect(boss.work).toHaveBeenCalledWith("classify-ticket", expect.any(Function));
  });

  it("classifies the job's ticket when the worker gets it", async () => {
    ai.classifyTicket.mockResolvedValue("refund_request");
    await startQueue();
    const [, worker] = boss.work.mock.calls[0]!;

    await worker([{ data: job }]);

    expect(db.ticket.update).toHaveBeenCalledWith({
      where: { id: 8 },
      data: { category: "refund_request" },
    });
  });

  it("queues a ticket's id, subject and body", async () => {
    await sendClassifyTicketJob({ id: 8, subject: job.subject, body: job.body });

    expect(boss.send).toHaveBeenCalledWith("classify-ticket", job);
  });

  it("stops gracefully, giving running jobs 30 seconds", async () => {
    await stopQueue();

    expect(boss.stop).toHaveBeenCalledWith({ graceful: true, timeout: 30_000 });
  });
});

describe("handleClassifyTicketJob", () => {
  it("saves the category the model picks", async () => {
    ai.classifyTicket.mockResolvedValue("technical_question");

    await handleClassifyTicketJob(job);

    expect(ai.classifyTicket).toHaveBeenCalledWith({
      subject: "Charged twice",
      body: "Please refund the second charge.",
    });
    expect(db.ticket.update).toHaveBeenCalledWith({
      where: { id: 8 },
      data: { category: "technical_question" },
    });
  });

  it("throws when the model fails, so pg-boss retries the job", async () => {
    ai.classifyTicket.mockRejectedValue(new Error("credit balance is too low"));

    await expect(handleClassifyTicketJob(job)).rejects.toThrow("credit balance is too low");
    expect(db.ticket.update).not.toHaveBeenCalled();
  });

  it("throws when saving fails, so pg-boss retries the job", async () => {
    ai.classifyTicket.mockResolvedValue("general_question");
    db.ticket.update.mockRejectedValue(new Error("connection lost"));

    await expect(handleClassifyTicketJob(job)).rejects.toThrow("connection lost");
  });
});
