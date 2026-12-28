import { describe, expect, it } from "bun:test";
import { db } from "../test/setup";
import { request } from "../test/request";
import ticketsRouter from "./tickets";

const updatedTicket = {
  id: 7,
  subject: "Cannot log in",
  assignedTo: { id: "u2", name: "Jane Doe" },
};

const patch = (body: unknown, id: string | number = 7) =>
  request(ticketsRouter, "PATCH", `/${id}`, body);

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

  it("returns the same fields as the detail endpoint, without the email HTML", async () => {
    db.ticket.findUnique.mockResolvedValue({ id: 7 });
    db.user.findFirst.mockResolvedValue({ id: "u2" });
    db.ticket.update.mockResolvedValue(updatedTicket);

    await patch({ assignedToId: "u2" });

    const { select } = db.ticket.update.mock.calls[0]![0];
    expect(select.assignedTo).toEqual({ select: { id: true, name: true } });
    expect(select.body).toBe(true);
    expect(select.bodyHtml).toBeUndefined();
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
