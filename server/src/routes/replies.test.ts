import { describe, expect, it } from "bun:test";
import { Router } from "express";
import { currentUser, db } from "../test/setup";
import { request } from "../test/request";
import repliesRouter from "./replies";

// Mounted the way index.ts mounts it, so :ticketId reaches the router.
const app = Router();
app.use("/:ticketId/replies", repliesRouter);

const reply = {
  id: 1,
  body: "Try resetting your password",
  bodyHtml: null,
  senderType: "agent",
  user: { id: currentUser.id, name: currentUser.name },
  createdAt: "2026-12-28T10:00:00.000Z",
};

describe("GET /api/tickets/:ticketId/replies", () => {
  it("returns the ticket's replies, oldest first", async () => {
    db.ticket.findUnique.mockResolvedValue({ id: 7 });
    db.reply.findMany.mockResolvedValue([reply]);

    const res = await request(app, "GET", "/7/replies");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ replies: [reply] });
    expect(db.reply.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ticketId: 7 },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
    );
  });

  it("returns 404 for a ticket that doesn't exist", async () => {
    db.ticket.findUnique.mockResolvedValue(null);

    const res = await request(app, "GET", "/7/replies");

    expect(res.status).toBe(404);
    expect(db.reply.findMany).not.toHaveBeenCalled();
  });

  it("rejects an invalid ticket id with 400", async () => {
    const res = await request(app, "GET", "/abc/replies");

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Invalid ticket ID" });
  });
});

describe("POST /api/tickets/:ticketId/replies", () => {
  it("saves the trimmed reply as the signed-in agent and returns it", async () => {
    db.ticket.findUnique.mockResolvedValue({ id: 7 });
    db.reply.create.mockResolvedValue(reply);

    const res = await request(app, "POST", "/7/replies", { body: "  Try resetting your password \n" });

    expect(res.status).toBe(201);
    expect(res.body).toEqual(reply);
    expect(db.reply.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          body: "Try resetting your password",
          senderType: "agent",
          ticketId: 7,
          userId: currentUser.id,
        },
      }),
    );
  });

  it("ignores a senderType or userId sent by the client", async () => {
    db.ticket.findUnique.mockResolvedValue({ id: 7 });
    db.reply.create.mockResolvedValue(reply);

    await request(app, "POST", "/7/replies", { body: "Hi", senderType: "customer", userId: "u9" });

    const { data } = db.reply.create.mock.calls[0]![0];
    expect(data.senderType).toBe("agent");
    expect(data.userId).toBe(currentUser.id);
  });

  it.each([
    ["a missing body", {}],
    ["a blank body", { body: "   " }],
    ["a body over 10,000 characters", { body: "a".repeat(10001) }],
  ])("rejects %s with 400", async (_label, body) => {
    const res = await request(app, "POST", "/7/replies", body);

    expect(res.status).toBe(400);
    expect(db.reply.create).not.toHaveBeenCalled();
  });

  it("returns 404 for a ticket that doesn't exist", async () => {
    db.ticket.findUnique.mockResolvedValue(null);

    const res = await request(app, "POST", "/7/replies", { body: "Hi" });

    expect(res.status).toBe(404);
    expect(db.reply.create).not.toHaveBeenCalled();
  });

  it("rejects an invalid ticket id with 400", async () => {
    const res = await request(app, "POST", "/0/replies", { body: "Hi" });

    expect(res.status).toBe(400);
    expect(db.reply.create).not.toHaveBeenCalled();
  });
});
