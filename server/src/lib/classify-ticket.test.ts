import { beforeEach, describe, expect, it, mock } from "bun:test";
import { boss, db, workerFor } from "../test/setup";

// The model call has its own tests in ai.test.ts.
const ai = { classifyTicket: mock<(...args: any[]) => Promise<string>>() };
mock.module("./ai", () => ai);

const { registerClassifyWorker, sendClassifyJob } = await import("./classify-ticket");

const job = { ticketId: 8, subject: "Charged twice", body: "Please refund the second charge." };

beforeEach(() => ai.classifyTicket.mockReset());

// Registers the worker on the fake pg-boss and runs one job through it.
async function runJob() {
  await registerClassifyWorker(boss as any);
  await workerFor("classify-ticket")([{ data: job }]);
}

describe("registerClassifyWorker", () => {
  it("creates the classify-ticket queue, retrying failed jobs with backoff", async () => {
    await registerClassifyWorker(boss as any);

    expect(boss.createQueue).toHaveBeenCalledWith("classify-ticket", {
      retryLimit: 3,
      retryDelay: 30,
      retryBackoff: true,
    });
  });

  it("saves the category the model picks", async () => {
    ai.classifyTicket.mockResolvedValue("technical_question");

    await runJob();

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

    await expect(runJob()).rejects.toThrow("credit balance is too low");
    expect(db.ticket.update).not.toHaveBeenCalled();
  });

  it("throws when saving fails, so pg-boss retries the job", async () => {
    ai.classifyTicket.mockResolvedValue("general_question");
    db.ticket.update.mockRejectedValue(new Error("connection lost"));

    await expect(runJob()).rejects.toThrow("connection lost");
  });
});

describe("sendClassifyJob", () => {
  it("queues a ticket's id, subject and body", async () => {
    await sendClassifyJob({ id: 8, subject: job.subject, body: job.body });

    expect(boss.send).toHaveBeenCalledWith("classify-ticket", job);
  });
});
