import { describe, expect, it } from "bun:test";
import { db } from "../test/setup";
import { request } from "../test/request";
import usersRouter from "./users";

const agent = { id: "u2", name: "Jane Doe", role: "agent", deletedAt: null };

describe("DELETE /api/users/:id", () => {
  it("unassigns the user's tickets in the same transaction as the delete", async () => {
    db.user.findUnique.mockResolvedValue(agent);
    db.user.update.mockReturnValue(Promise.resolve(agent));
    db.session.deleteMany.mockReturnValue(Promise.resolve({ count: 1 }));
    db.ticket.updateMany.mockReturnValue(Promise.resolve({ count: 3 }));

    const res = await request(usersRouter, "DELETE", "/u2");

    expect(res.status).toBe(204);
    expect(db.ticket.updateMany).toHaveBeenCalledWith({
      where: { assignedToId: "u2" },
      data: { assignedToId: null },
    });
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    const [queries] = db.$transaction.mock.calls[0]!;
    expect(queries).toContain(db.ticket.updateMany.mock.results[0]!.value);
    expect(queries).toContain(db.user.update.mock.results[0]!.value);
  });

  it("leaves tickets alone when the user doesn't exist", async () => {
    db.user.findUnique.mockResolvedValue(null);

    const res = await request(usersRouter, "DELETE", "/missing");

    expect(res.status).toBe(404);
    expect(db.ticket.updateMany).not.toHaveBeenCalled();
  });

  it("leaves tickets alone when the user was already deleted", async () => {
    db.user.findUnique.mockResolvedValue({ ...agent, deletedAt: new Date() });

    const res = await request(usersRouter, "DELETE", "/u2");

    expect(res.status).toBe(404);
    expect(db.ticket.updateMany).not.toHaveBeenCalled();
  });

  it("leaves tickets alone when the user is an admin", async () => {
    db.user.findUnique.mockResolvedValue({ ...agent, role: "admin" });

    const res = await request(usersRouter, "DELETE", "/u2");

    expect(res.status).toBe(403);
    expect(db.ticket.updateMany).not.toHaveBeenCalled();
  });
});
