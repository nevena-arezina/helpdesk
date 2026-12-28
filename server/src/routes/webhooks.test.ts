import { describe, expect, it } from "bun:test";
import { db } from "../test/setup";
import { request } from "../test/request";
import webhooksRouter from "./webhooks";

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
      data: { body: "Still broken", senderType: "customer", ticketId: 7 },
    });
    expect(db.ticket.create).not.toHaveBeenCalled();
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

  it("returns 400 for an invalid payload", async () => {
    const res = await request(webhooksRouter, "POST", url, { ...email, from: "not-an-email" });

    expect(res.status).toBe(400);
    expect(db.ticket.findFirst).not.toHaveBeenCalled();
  });

  it("returns 401 for a wrong secret", async () => {
    const res = await request(webhooksRouter, "POST", "/inbound-email?secret=wrong", email);

    expect(res.status).toBe(401);
    expect(db.ticket.findFirst).not.toHaveBeenCalled();
  });
});
