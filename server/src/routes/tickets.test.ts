import { beforeEach, describe, expect, it, mock } from "bun:test";
import { db } from "../test/setup";
import { request } from "../test/request";
import ticketsRouter from "./tickets";

// The route never calls the model: lib/ai has its own tests. Mocked here, not
// in the preload, so that ai.test.ts gets the real module.
const ai = {
  polishReply: mock<(...args: any[]) => Promise<string>>(),
  summarizeTicket: mock<(...args: any[]) => Promise<string>>(),
};
mock.module("../lib/ai", () => ai);
beforeEach(() => ai.summarizeTicket.mockReset());

const updatedTicket = {
  id: 7,
  subject: "Cannot log in",
  assignedTo: { id: "u2", name: "Jane Doe" },
};

const patch = (body: unknown, id: string | number = 7) =>
  request(ticketsRouter, "PATCH", `/${id}`, body);

const list = (query = "") => request(ticketsRouter, "GET", `/${query}`);
const findManyArgs = () => db.ticket.findMany.mock.calls[0]![0];

describe("GET /api/tickets/stats", () => {
  it("returns the dashboard stats for the AI agent, with the counts as numbers", async () => {
    db.$queryRaw.mockResolvedValue([
      {
        totalTickets: 40n,
        openTickets: 12n,
        resolvedByAI: 9n,
        aiResolutionRate: 37.5,
        avgResolutionTime: 5400,
      },
    ]);

    const res = await request(ticketsRouter, "GET", "/stats");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      totalTickets: 40,
      openTickets: 12,
      resolvedByAI: 9,
      aiResolutionRate: 37.5,
      avgResolutionTime: 5400,
    });
    // A tagged template: the strings, then the values bound as parameters.
    const [strings, aiAgentId] = db.$queryRaw.mock.calls[0]!;
    expect(strings.join("?")).toBe("SELECT * FROM get_ticket_stats(?)");
    expect(aiAgentId).toBe("ai-agent");
  });
});

describe("GET /api/tickets/stats/daily-volume", () => {
  it("returns the last 30 days from get_daily_ticket_volume, with the counts as numbers", async () => {
    db.$queryRaw.mockResolvedValue([
      { date: "2026-12-28", tickets: 0n },
      { date: "2026-12-29", tickets: 5n },
    ]);

    const res = await request(ticketsRouter, "GET", "/stats/daily-volume");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [
        { date: "2026-12-28", tickets: 0 },
        { date: "2026-12-29", tickets: 5 },
      ],
    });
    const [strings, days] = db.$queryRaw.mock.calls[0]!;
    expect(strings.join("?")).toBe("SELECT * FROM get_daily_ticket_volume(?::integer)");
    expect(days).toBe(30);
  });
});

describe("GET /api/tickets", () => {
  it("returns the first 10 tickets, newest first, with the total", async () => {
    db.ticket.findMany.mockResolvedValue([{ id: 7 }]);
    db.ticket.count.mockResolvedValue(25);

    const res = await list();

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ tickets: [{ id: 7 }], total: 25, page: 1, pageSize: 10 });
    expect(findManyArgs()).toMatchObject({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: 0,
      take: 10,
    });
  });

  it("leaves out tickets the AI is still working on unless a status is asked for", async () => {
    db.ticket.findMany.mockResolvedValue([]);
    db.ticket.count.mockResolvedValue(0);

    await list();

    expect(findManyArgs().where.status).toEqual({ in: ["open", "resolved", "closed"] });
  });

  it("sorts by the requested field and order, with id breaking ties", async () => {
    db.ticket.findMany.mockResolvedValue([]);
    db.ticket.count.mockResolvedValue(0);

    await list("?sortBy=subject&sortOrder=asc");

    expect(findManyArgs().orderBy).toEqual([{ subject: "asc" }, { id: "asc" }]);
  });

  it("filters by status and category, and counts with the same filter", async () => {
    db.ticket.findMany.mockResolvedValue([]);
    db.ticket.count.mockResolvedValue(0);

    await list("?status=open&category=refund_request");

    const { where } = findManyArgs();
    expect(where).toEqual({ status: "open", category: "refund_request" });
    expect(db.ticket.count).toHaveBeenCalledWith({ where });
  });

  it("searches subject, sender name and sender email, ignoring case", async () => {
    db.ticket.findMany.mockResolvedValue([]);
    db.ticket.count.mockResolvedValue(0);

    await list("?search=%20printer%20");

    const contains = { contains: "printer", mode: "insensitive" };
    expect(findManyArgs().where.OR).toEqual([
      { subject: contains },
      { senderName: contains },
      { senderEmail: contains },
    ]);
  });

  it("searches for %, _ and \\ as plain text", async () => {
    db.ticket.findMany.mockResolvedValue([]);
    db.ticket.count.mockResolvedValue(0);

    await list(`?search=${encodeURIComponent("50%_off\\")}`);

    expect(findManyArgs().where.OR[0].subject.contains).toBe("50\\%\\_off\\\\");
  });

  it("treats a blank search as no search", async () => {
    db.ticket.findMany.mockResolvedValue([]);
    db.ticket.count.mockResolvedValue(0);

    await list("?search=%20%20");

    expect(findManyArgs().where.OR).toBeUndefined();
  });

  it("skips to the requested page", async () => {
    db.ticket.findMany.mockResolvedValue([]);
    db.ticket.count.mockResolvedValue(0);

    const res = await list("?page=3&pageSize=20");

    expect(findManyArgs()).toMatchObject({ skip: 40, take: 20 });
    expect(res.body).toMatchObject({ page: 3, pageSize: 20 });
  });

  it.each([
    ["an unknown sortBy", "?sortBy=bogus"],
    ["an unknown status", "?status=bogus"],
    ["a status only the AI uses", "?status=processing"],
    ["a search over 200 characters", `?search=${"a".repeat(201)}`],
    ["page 0", "?page=0"],
    ["a pageSize over 100", "?pageSize=101"],
  ])("rejects %s with 400", async (_label, query) => {
    const res = await list(query);

    expect(res.status).toBe(400);
    expect(db.ticket.findMany).not.toHaveBeenCalled();
  });
});

describe("GET /api/tickets/:id", () => {
  it("returns the ticket, with the email HTML for the client to sanitize", async () => {
    db.ticket.findUnique.mockResolvedValue(updatedTicket);

    const res = await request(ticketsRouter, "GET", "/7");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(updatedTicket);
    const { where, select } = db.ticket.findUnique.mock.calls[0]![0];
    expect(where).toEqual({ id: 7 });
    expect(select.body).toBe(true);
    expect(select.bodyHtml).toBe(true);
  });

  it("returns 404 when the ticket doesn't exist", async () => {
    db.ticket.findUnique.mockResolvedValue(null);

    const res = await request(ticketsRouter, "GET", "/7");

    expect(res.status).toBe(404);
  });

  it("rejects an invalid ticket id with 400", async () => {
    const res = await request(ticketsRouter, "GET", "/abc");

    expect(res.status).toBe(400);
    expect(db.ticket.findUnique).not.toHaveBeenCalled();
  });
});

describe("POST /api/tickets/:id/summary", () => {
  const thread = {
    subject: "Can't log in",
    body: "I get an error when I sign in.",
    senderName: "Alice Smith",
    replies: [
      { body: "Try resetting your password.", senderType: "agent", user: { name: "Jane Doe" } },
      { body: "That didn't help.", senderType: "customer", user: null },
      { body: "Looking into it.", senderType: "agent", user: null },
    ],
  };

  it("summarizes the original message and the replies, oldest first, without saving", async () => {
    db.ticket.findUnique.mockResolvedValue(thread);
    ai.summarizeTicket.mockResolvedValue("Alice can't log in; a password reset didn't help.");

    const res = await request(ticketsRouter, "POST", "/7/summary");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ summary: "Alice can't log in; a password reset didn't help." });
    const { where, select } = db.ticket.findUnique.mock.calls[0]![0];
    expect(where).toEqual({ id: 7 });
    expect(select.replies.orderBy).toEqual([{ createdAt: "asc" }, { id: "asc" }]);
    expect(ai.summarizeTicket).toHaveBeenCalledWith({
      subject: "Can't log in",
      messages: [
        { author: "Alice Smith", senderType: "customer", body: "I get an error when I sign in." },
        { author: "Jane Doe", senderType: "agent", body: "Try resetting your password." },
        { author: "Alice Smith", senderType: "customer", body: "That didn't help." },
        // The agent who wrote it was deleted.
        { author: "Agent", senderType: "agent", body: "Looking into it." },
      ],
    });
    expect(db.ticket.update).not.toHaveBeenCalled();
  });

  it("generates a new summary on every request", async () => {
    db.ticket.findUnique.mockResolvedValue(thread);
    ai.summarizeTicket.mockResolvedValueOnce("First").mockResolvedValueOnce("Second");

    const first = await request(ticketsRouter, "POST", "/7/summary");
    const second = await request(ticketsRouter, "POST", "/7/summary");

    expect(first.body).toEqual({ summary: "First" });
    expect(second.body).toEqual({ summary: "Second" });
    expect(ai.summarizeTicket).toHaveBeenCalledTimes(2);
  });

  it("returns 502 when the model returns nothing", async () => {
    db.ticket.findUnique.mockResolvedValue(thread);
    ai.summarizeTicket.mockResolvedValue("");

    const res = await request(ticketsRouter, "POST", "/7/summary");

    expect(res.status).toBe(502);
    expect(res.body).toEqual({ error: "Couldn't summarize the ticket. Please try again." });
  });

  it("returns 404 when the ticket doesn't exist", async () => {
    db.ticket.findUnique.mockResolvedValue(null);

    const res = await request(ticketsRouter, "POST", "/7/summary");

    expect(res.status).toBe(404);
    expect(ai.summarizeTicket).not.toHaveBeenCalled();
  });

  it("rejects an invalid ticket id with 400", async () => {
    const res = await request(ticketsRouter, "POST", "/abc/summary");

    expect(res.status).toBe(400);
    expect(ai.summarizeTicket).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/tickets/:id", () => {
  it("assigns the ticket to an existing agent and returns it", async () => {
    db.ticket.findUnique.mockResolvedValue({ id: 7 });
    db.user.findFirst.mockResolvedValue({ id: "u2" });
    db.ticket.update.mockResolvedValue(updatedTicket);

    const res = await patch({ assignedToId: "u2" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual(updatedTicket);
    expect(db.user.findFirst).toHaveBeenCalledWith({
      where: { id: "u2", deletedAt: null },
      select: { id: true },
    });
    expect(db.ticket.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 7 }, data: { assignedToId: "u2" } }),
    );
  });

  it("returns the same fields as the detail endpoint", async () => {
    db.ticket.findUnique.mockResolvedValue({ id: 7 });
    db.user.findFirst.mockResolvedValue({ id: "u2" });
    db.ticket.update.mockResolvedValue(updatedTicket);

    await patch({ assignedToId: "u2" });

    const { select } = db.ticket.update.mock.calls[0]![0];
    expect(select.assignedTo).toEqual({ select: { id: true, name: true } });
    expect(select.body).toBe(true);
    expect(select.bodyHtml).toBe(true);
  });

  it("unassigns the ticket when assignedToId is null, without looking up a user", async () => {
    db.ticket.findUnique.mockResolvedValue({ id: 7 });
    db.ticket.update.mockResolvedValue({ ...updatedTicket, assignedTo: null });

    const res = await patch({ assignedToId: null });

    expect(res.status).toBe(200);
    expect(res.body.assignedTo).toBeNull();
    expect(db.user.findFirst).not.toHaveBeenCalled();
    expect(db.ticket.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { assignedToId: null } }),
    );
  });

  it.each(["abc", "0", "-3", "1.5"])("rejects the ticket id %p with 400", async (id) => {
    const res = await patch({ assignedToId: "u2" }, id);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Invalid ticket ID" });
    expect(db.ticket.update).not.toHaveBeenCalled();
  });

  it.each([
    ["a number as assignedToId", { assignedToId: 5 }],
    ["an empty assignedToId", { assignedToId: "" }],
    ["an unknown status", { status: "pending" }],
    ["a status only the AI uses", { status: "new" }],
    ["a null status", { status: null }],
    ["an unknown category", { category: "billing" }],
  ])("rejects %s with 400", async (_label, body) => {
    const res = await patch(body);

    expect(res.status).toBe(400);
    expect(db.ticket.findUnique).not.toHaveBeenCalled();
    expect(db.ticket.update).not.toHaveBeenCalled();
  });

  it("returns 404 when the ticket doesn't exist", async () => {
    db.ticket.findUnique.mockResolvedValue(null);

    const res = await patch({ assignedToId: "u2" });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Ticket not found" });
    expect(db.ticket.update).not.toHaveBeenCalled();
  });

  it("rejects an unknown or deleted agent with 400", async () => {
    db.ticket.findUnique.mockResolvedValue({ id: 7 });
    db.user.findFirst.mockResolvedValue(null);

    const res = await patch({ assignedToId: "deleted-user" });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Invalid agent" });
    expect(db.ticket.update).not.toHaveBeenCalled();
  });

  it.each([
    ["no fields", {}],
    ["only unknown fields", { subject: "New subject" }],
  ])("rejects a body with %s as having nothing to update", async (_label, body) => {
    const res = await patch(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Nothing to update" });
    expect(db.ticket.update).not.toHaveBeenCalled();
  });

  it("updates the status without touching the other fields", async () => {
    db.ticket.findUnique.mockResolvedValue({ id: 7 });
    db.ticket.update.mockResolvedValue({ ...updatedTicket, status: "resolved" });

    const res = await patch({ status: "resolved" });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("resolved");
    expect(db.user.findFirst).not.toHaveBeenCalled();
    const { data } = db.ticket.update.mock.calls[0]![0];
    expect(data).toEqual({ assignedToId: undefined, status: "resolved", category: undefined });
  });

  it("updates the category", async () => {
    db.ticket.findUnique.mockResolvedValue({ id: 7 });
    db.ticket.update.mockResolvedValue({ ...updatedTicket, category: "refund_request" });

    const res = await patch({ category: "refund_request" });

    expect(res.status).toBe(200);
    expect(db.ticket.update.mock.calls[0]![0].data.category).toBe("refund_request");
  });

  it("clears the category when it is null", async () => {
    db.ticket.findUnique.mockResolvedValue({ id: 7 });
    db.ticket.update.mockResolvedValue({ ...updatedTicket, category: null });

    const res = await patch({ category: null });

    expect(res.status).toBe(200);
    expect(db.ticket.update.mock.calls[0]![0].data.category).toBeNull();
  });

  it("updates several fields at once", async () => {
    db.ticket.findUnique.mockResolvedValue({ id: 7 });
    db.user.findFirst.mockResolvedValue({ id: "u2" });
    db.ticket.update.mockResolvedValue(updatedTicket);

    await patch({ status: "closed", category: "general_question", assignedToId: "u2" });

    expect(db.ticket.update.mock.calls[0]![0].data).toEqual({
      assignedToId: "u2",
      status: "closed",
      category: "general_question",
    });
  });
});
