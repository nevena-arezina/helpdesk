import { beforeEach, describe, expect, it, mock, spyOn } from "bun:test";
import { db } from "../test/setup";
import { request } from "../test/request";

// The route only queues the job: lib/queue has its own tests.
const sendClassifyTicketJob = mock<(...args: any[]) => Promise<void>>();
mock.module("../lib/queue", () => ({ sendClassifyTicketJob }));
beforeEach(() => {
  sendClassifyTicketJob.mockReset();
  sendClassifyTicketJob.mockResolvedValue(undefined);
});

const { default: webhooksRouter } = await import("./webhooks");

// WEBHOOK_SECRET comes from .env.test.
const url = `/inbound-email?secret=${process.env.WEBHOOK_SECRET}`;

const email = {
  from: "alice@example.com",
  fromName: "Alice Smith",
  subject: "Re: Fwd: Cannot log in",
  body: "Still broken",
};

describe("POST /api/webhooks/inbound-email", () => {
  it("adds a reply from the same sender to their open ticket", async () => {
    const existing = { id: 7, subject: "Cannot log in" };
    db.ticket.findFirst.mockResolvedValue(existing);

    const res = await request(webhooksRouter, "POST", url, email);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ticket: existing });
    expect(db.ticket.findFirst).toHaveBeenCalledWith({
      where: {
        senderEmail: "alice@example.com",
        status: "open",
        subject: { equals: "Cannot log in", mode: "insensitive" },
      },
    });
    expect(db.reply.create).toHaveBeenCalledWith({
      data: { body: "Still broken", bodyHtml: null, senderType: "customer", ticketId: 7 },
    });
    expect(db.ticket.create).not.toHaveBeenCalled();
    expect(sendClassifyTicketJob).not.toHaveBeenCalled();
  });

  it("creates a ticket, without the reply prefixes, when no open ticket matches", async () => {
    db.ticket.findFirst.mockResolvedValue(null);
    db.ticket.create.mockResolvedValue({ id: 8 });

    const res = await request(webhooksRouter, "POST", url, email);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ ticket: { id: 8 } });
    expect(db.ticket.create).toHaveBeenCalledWith({
      data: {
        subject: "Cannot log in",
        body: "Still broken",
        bodyHtml: null,
        senderName: "Alice Smith",
        senderEmail: "alice@example.com",
      },
    });
    expect(db.reply.create).not.toHaveBeenCalled();
  });

  it("queues the new ticket for classification", async () => {
    const ticket = { id: 8, subject: "Cannot log in", body: "Still broken" };
    db.ticket.findFirst.mockResolvedValue(null);
    db.ticket.create.mockResolvedValue(ticket);

    await request(webhooksRouter, "POST", url, email);

    expect(sendClassifyTicketJob).toHaveBeenCalledWith(ticket);
  });

  it("still creates the ticket when it can't be queued for classification", async () => {
    const error = new Error("connection lost");
    db.ticket.findFirst.mockResolvedValue(null);
    db.ticket.create.mockResolvedValue({ id: 8 });
    sendClassifyTicketJob.mockRejectedValue(error);
    const consoleError = spyOn(console, "error").mockImplementation(() => {});

    try {
      const res = await request(webhooksRouter, "POST", url, email);

      expect(res.status).toBe(201);
      await Promise.resolve();
      expect(consoleError).toHaveBeenCalledWith(
        "Failed to queue classification for ticket 8:",
        error,
      );
    } finally {
      consoleError.mockRestore();
    }
  });

  it.each(["RE: ", "Fwd: ", "re: fwd: Re: "])("strips a %p prefix from the subject", async (prefix) => {
    db.ticket.findFirst.mockResolvedValue(null);
    db.ticket.create.mockResolvedValue({ id: 8 });

    await request(webhooksRouter, "POST", url, { ...email, subject: `${prefix}Cannot log in` });

    expect(db.ticket.create.mock.calls[0]![0].data.subject).toBe("Cannot log in");
  });

  it("keeps the email's HTML body on a new ticket", async () => {
    db.ticket.findFirst.mockResolvedValue(null);
    db.ticket.create.mockResolvedValue({ id: 8 });

    await request(webhooksRouter, "POST", url, { ...email, bodyHtml: "<p>Hi</p>" });

    expect(db.ticket.create.mock.calls[0]![0].data.bodyHtml).toBe("<p>Hi</p>");
  });

  it("keeps the email's HTML body on a customer reply", async () => {
    db.ticket.findFirst.mockResolvedValue({ id: 7 });

    await request(webhooksRouter, "POST", url, { ...email, bodyHtml: "<p>Hi</p>" });

    expect(db.reply.create.mock.calls[0]![0].data.bodyHtml).toBe("<p>Hi</p>");
  });

  it.each([
    ["a missing from", { from: undefined }],
    ["a missing fromName", { fromName: undefined }],
    ["a missing subject", { subject: undefined }],
    ["a missing body", { body: undefined }],
    ["an invalid sender email", { from: "not-an-email" }],
    ["a blank sender name", { fromName: "   " }],
    ["a blank subject", { subject: "   " }],
    ["a sender name over 255 characters", { fromName: "a".repeat(256) }],
    ["a subject over 255 characters", { subject: "a".repeat(256) }],
    ["a body over 1,000 characters", { body: "a".repeat(1001) }],
    ["an HTML body over 2,000 characters", { bodyHtml: "a".repeat(2001) }],
  ])("returns 400 for %s", async (_label, overrides) => {
    const res = await request(webhooksRouter, "POST", url, { ...email, ...overrides });

    expect(res.status).toBe(400);
    expect(db.ticket.findFirst).not.toHaveBeenCalled();
    expect(sendClassifyTicketJob).not.toHaveBeenCalled();
  });

  it("returns 401 for a wrong secret", async () => {
    const res = await request(webhooksRouter, "POST", "/inbound-email?secret=wrong", email);

    expect(res.status).toBe(401);
    expect(db.ticket.findFirst).not.toHaveBeenCalled();
  });
});
