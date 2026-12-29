import { beforeEach, describe, expect, it, mock, spyOn } from "bun:test";
import { MockLanguageModelV4 } from "ai/test";
import { boss, db, workerFor } from "../test/setup";

// What the mock model answers with, or throws. Each test sets it.
let modelReply = "";
let modelError: Error | null = null;

const model = new MockLanguageModelV4({
  doGenerate: async () => {
    if (modelError) throw modelError;
    return {
      content: [{ type: "text", text: modelReply }],
      finishReason: { unified: "stop", raw: undefined },
      usage: {
        inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 20, text: 20, reasoning: undefined },
      },
      warnings: [],
    };
  },
});

// The real generateText runs against the mock model: no network, no API key.
const anthropic = mock((_modelId: string) => model);
mock.module("@ai-sdk/anthropic", () => ({ anthropic }));

const { registerAutoResolveWorker, sendAutoResolveJob } = await import("./auto-resolve-ticket");

const job = { ticketId: 8, subject: "Forgot my password", body: "How do I reset it?", senderName: "Bob Miller" };
const reply = "Hi Bob,\n\nClick Forgot Password on the login page.\n\nBest regards,\nCode with Mosh Support";

beforeEach(() => {
  modelReply = "";
  modelError = null;
  model.doGenerateCalls.length = 0;
  // The AI still owns the ticket. Tests where an agent got there first override this.
  db.ticket.updateMany.mockResolvedValue({ count: 1 });
});

// Registers the worker on the fake pg-boss and runs one job through it.
async function runJob() {
  await registerAutoResolveWorker(boss as any);
  await workerFor("auto-resolve-ticket")([{ data: job }]);
}

// Each status change, in order.
const statusUpdates = () => db.ticket.updateMany.mock.calls.map(([args]) => args);
const claim = {
  where: { id: 8, status: { in: ["new", "processing"] } },
  data: { status: "processing" },
};

describe("registerAutoResolveWorker", () => {
  it("creates the auto-resolve-ticket queue, retrying failed jobs with backoff", async () => {
    await registerAutoResolveWorker(boss as any);

    expect(boss.createQueue).toHaveBeenCalledWith("auto-resolve-ticket", {
      retryLimit: 3,
      retryDelay: 30,
      retryBackoff: true,
    });
  });

  it("marks the ticket processing, then resolves it with the model's reply", async () => {
    modelReply = `  ${reply}\n`;

    await runJob();

    expect(statusUpdates()).toEqual([
      claim,
      { where: { id: 8, status: "processing" }, data: { status: "resolved" } },
    ]);
    expect(db.reply.create).toHaveBeenCalledWith({
      data: { body: reply, senderType: "agent", ticketId: 8, userId: null },
    });
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });

  it("sends the subject and body, with the knowledge base and the customer's first name, to Claude Haiku 5.5", async () => {
    modelReply = "ESCALATE";

    await runJob();

    expect(anthropic).toHaveBeenCalledWith("claude-haiku-5-5");
    const [system, user] = model.doGenerateCalls[0]!.prompt;
    expect(system!.role).toBe("system");
    expect(system!.content).toContain("Use ONLY the following knowledge base");
    // The real knowledge base.
    expect(system!.content).toContain("30-day money-back guarantee");
    expect(system!.content).toContain("Address the customer by their first name: Bob");
    expect(system!.content).toContain('respond with exactly "ESCALATE"');
    expect(system!.content).toContain("no Markdown");
    expect(user).toEqual({
      role: "user",
      content: [{ type: "text", text: "Subject: Forgot my password\n\nBody: How do I reset it?" }],
    });
  });

  it("opens the ticket for agents, unassigned from the AI, when the model escalates", async () => {
    modelReply = "ESCALATE";

    await runJob();

    expect(statusUpdates()[1]).toEqual({ where: { id: 8, status: "processing" }, data: { status: "open", assignedToId: null } });
    expect(db.reply.create).not.toHaveBeenCalled();
  });

  it("opens the ticket for agents, unassigned and without retrying, when the model fails", async () => {
    modelError = new Error("credit balance is too low");
    const consoleError = spyOn(console, "error").mockImplementation(() => {});

    try {
      await runJob();

      expect(statusUpdates()[1]).toEqual({ where: { id: 8, status: "processing" }, data: { status: "open", assignedToId: null } });
      expect(db.reply.create).not.toHaveBeenCalled();
      expect(consoleError).toHaveBeenCalledWith("Auto-resolve AI call failed for ticket 8:", expect.any(Error));
    } finally {
      consoleError.mockRestore();
    }
  });

  it("does nothing when an agent changed the ticket before the job ran", async () => {
    db.ticket.updateMany.mockResolvedValue({ count: 0 });

    await runJob();

    expect(model.doGenerateCalls).toHaveLength(0);
    expect(statusUpdates()).toEqual([claim]);
  });

  it("adds no reply when an agent changed the ticket while the AI was answering", async () => {
    modelReply = reply;
    db.ticket.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });

    await runJob();

    expect(db.reply.create).not.toHaveBeenCalled();
  });

  it("throws when saving the reply fails, so pg-boss retries the job", async () => {
    modelReply = reply;
    db.reply.create.mockRejectedValue(new Error("connection lost"));

    await expect(runJob()).rejects.toThrow("connection lost");
  });
});

describe("sendAutoResolveJob", () => {
  it("queues a ticket's id, subject, body and sender name", async () => {
    await sendAutoResolveJob({ id: 8, subject: job.subject, body: job.body, senderName: job.senderName });

    expect(boss.send).toHaveBeenCalledWith("auto-resolve-ticket", job);
  });
});
