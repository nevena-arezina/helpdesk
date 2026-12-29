import { beforeEach, describe, expect, it, mock } from "bun:test";
import { MockLanguageModelV4 } from "ai/test";

// What the mock model answers with. Each test sets it.
let modelReply = "";

const model = new MockLanguageModelV4({
  doGenerate: async () => ({
    content: [{ type: "text", text: modelReply }],
    finishReason: { unified: "stop", raw: undefined },
    usage: {
      inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
      outputTokens: { total: 20, text: 20, reasoning: undefined },
    },
    warnings: [],
  }),
});

// The real generateText runs against the mock model: no network, no API key.
const anthropic = mock((_modelId: string) => model);
mock.module("@ai-sdk/anthropic", () => ({ anthropic }));

const { classifyTicket, polishReply, summarizeTicket } = await import("./ai");

const context = {
  draft: "thx for waiting, refund sent",
  subject: "Refund request",
  customerName: "Bob Miller",
  agentName: "Jane Doe",
};

beforeEach(() => {
  modelReply = "";
  model.doGenerateCalls.length = 0;
});

describe("polishReply", () => {
  it("uses Claude Haiku 5.5", () => {
    expect(anthropic).toHaveBeenCalledWith("claude-haiku-5-5");
  });

  it("greets the customer by first name and signs with the agent and team", async () => {
    modelReply = "Thank you for waiting. Your refund has been sent.";

    const reply = await polishReply(context);

    expect(reply).toBe(
      "Hi Bob,\n\n" +
        "Thank you for waiting. Your refund has been sent.\n\n" +
        "Best regards,\nJane Doe\nHelpdesk Team",
    );
  });

  it("uses the whole name when it is a single word", async () => {
    modelReply = "Your refund has been sent.";

    const reply = await polishReply({ ...context, customerName: "  Bob " });

    expect(reply.startsWith("Hi Bob,\n\n")).toBe(true);
  });

  it("trims whitespace around the model's text", async () => {
    modelReply = "\n\n  Your refund has been sent.  \n";

    const reply = await polishReply(context);

    expect(reply).toContain("Hi Bob,\n\nYour refund has been sent.\n\nBest regards,");
  });

  it("returns an empty string, without greeting or signature, when the model returns nothing", async () => {
    modelReply = "   ";

    expect(await polishReply(context)).toBe("");
  });

  it("sends the draft with the ticket's subject and customer, and the editing instructions", async () => {
    modelReply = "Your refund has been sent.";

    await polishReply(context);

    const [call] = model.doGenerateCalls;
    const [system, user] = call!.prompt;
    expect(system!.role).toBe("system");
    expect(system!.content).toContain("Don't add information");
    expect(system!.content).toContain("Leave out any greeting, closing or signature");
    expect(user).toEqual({
      role: "user",
      content: [
        {
          type: "text",
          text: "Ticket subject: Refund request\nCustomer: Bob Miller\n\nDraft reply:\nthx for waiting, refund sent",
        },
      ],
    });
  });

  it("lets errors from the model reach the caller", async () => {
    const failing = mock(async () => {
      throw new Error("credit balance is too low");
    });
    const original = model.doGenerate;
    model.doGenerate = failing as unknown as typeof model.doGenerate;

    try {
      await expect(polishReply(context)).rejects.toThrow("credit balance is too low");
    } finally {
      model.doGenerate = original;
    }
  });
});

describe("summarizeTicket", () => {
  const thread = {
    subject: "Refund request",
    messages: [
      { author: "Bob Miller", senderType: "customer" as const, body: "  I was charged twice.\n" },
      { author: "Jane Doe", senderType: "agent" as const, body: "I've refunded the second charge." },
    ],
  };

  it("returns the model's summary, trimmed", async () => {
    modelReply = "\n  Bob was charged twice; Jane refunded the second charge.  \n";

    expect(await summarizeTicket(thread)).toBe(
      "Bob was charged twice; Jane refunded the second charge.",
    );
  });

  it("returns an empty string when the model returns nothing", async () => {
    modelReply = "  ";

    expect(await summarizeTicket(thread)).toBe("");
  });

  it("sends the subject and each message, labelled with its sender, and the summary instructions", async () => {
    modelReply = "Summary";

    await summarizeTicket(thread);

    const [call] = model.doGenerateCalls;
    const [system, user] = call!.prompt;
    expect(system!.role).toBe("system");
    expect(system!.content).toContain("summarize support tickets");
    expect(system!.content).toContain("Only state what the messages say");
    expect(system!.content).toContain("2 or 3 sentences");
    expect(system!.content).toContain("never assume anyone's gender");
    expect(user).toEqual({
      role: "user",
      content: [
        {
          type: "text",
          text:
            "Ticket subject: Refund request\n\nConversation:\n\n" +
            "Customer (Bob Miller):\nI was charged twice.\n\n---\n\n" +
            "Agent (Jane Doe):\nI've refunded the second charge.",
        },
      ],
    });
  });
});

describe("classifyTicket", () => {
  const ticket = { subject: "Charged twice", body: "  Please refund the second charge.\n" };

  it("returns the category the model picks", async () => {
    modelReply = JSON.stringify({ result: "refund_request" });

    expect(await classifyTicket(ticket)).toBe("refund_request");
  });

  it("sends the subject and body, the categories and the classifying instructions", async () => {
    modelReply = JSON.stringify({ result: "refund_request" });

    await classifyTicket(ticket);

    const [call] = model.doGenerateCalls;
    const [system, user] = call!.prompt;
    expect(system!.role).toBe("system");
    expect(system!.content).toContain("classify support tickets");
    expect(system!.content).toContain("- general_question: General question");
    expect(system!.content).toContain("- technical_question: Technical question");
    expect(system!.content).toContain("- refund_request: Refund request");
    expect(user).toEqual({
      role: "user",
      content: [{ type: "text", text: "Subject: Charged twice\n\nPlease refund the second charge." }],
    });
    // Asks for one of the categories, not free text.
    expect(call!.responseFormat).toMatchObject({
      type: "json",
      schema: {
        properties: {
          result: { enum: ["general_question", "technical_question", "refund_request"] },
        },
      },
    });
  });

  it("throws when the model answers with something other than a category", async () => {
    modelReply = JSON.stringify({ result: "complaint" });

    await expect(classifyTicket(ticket)).rejects.toThrow();
  });
});
