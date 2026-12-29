import { describe, expect, it } from "bun:test";
import { db } from "../test/setup";
import { request } from "../test/request";
import usersRouter from "./users";

const agent = { id: "u2", name: "Jane Doe", role: "agent", deletedAt: null };

describe("GET /api/users", () => {
  it("lists users who haven't been deleted, except the AI agent", async () => {
    db.user.findMany.mockResolvedValue([agent]);

    const res = await request(usersRouter, "GET", "/");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ users: [agent] });
    expect(db.user.findMany.mock.calls[0]![0].where).toEqual({
      deletedAt: null,
      id: { not: "ai-agent" },
    });
  });
});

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

const input = { name: "Carol Agent", email: "Carol@Example.com", password: "password123" };

describe("POST /api/users", () => {
  it("creates an agent with a lowercased email and a hashed password", async () => {
    db.user.findUnique.mockResolvedValue(null);
    db.user.create.mockResolvedValue({ id: "u3", name: input.name, email: "carol@example.com" });
    db.account.create.mockResolvedValue({});

    const res = await request(usersRouter, "POST", "/", input);

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe("carol@example.com");
    expect(db.user.findUnique).toHaveBeenCalledWith({ where: { email: "carol@example.com" } });
    const { data: userData } = db.user.create.mock.calls[0]![0];
    expect(userData).toMatchObject({ email: "carol@example.com", role: "agent" });
    const { data: accountData } = db.account.create.mock.calls[0]![0];
    expect(accountData.userId).toBe(userData.id);
    expect(accountData.password).not.toBe(input.password);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });

  it("ignores a role sent by the client", async () => {
    db.user.findUnique.mockResolvedValue(null);
    db.user.create.mockResolvedValue({ id: "u3" });

    await request(usersRouter, "POST", "/", { ...input, role: "admin" });

    expect(db.user.create.mock.calls[0]![0].data.role).toBe("agent");
  });

  it("rejects an email that's already taken with 409", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u9" });

    const res = await request(usersRouter, "POST", "/", input);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Email already exists" });
    expect(db.user.create).not.toHaveBeenCalled();
  });

  it("rejects invalid input with 400", async () => {
    const res = await request(usersRouter, "POST", "/", { ...input, password: "short" });

    expect(res.status).toBe(400);
    expect(db.user.create).not.toHaveBeenCalled();
  });
});

describe("PUT /api/users/:id", () => {
  it("updates the name and lowercased email, keeping the password when it's blank", async () => {
    db.user.findUnique.mockResolvedValueOnce(agent).mockResolvedValueOnce(null);
    db.user.update.mockResolvedValue({ ...agent, name: input.name });

    const res = await request(usersRouter, "PUT", "/u2", { ...input, password: "" });

    expect(res.status).toBe(200);
    expect(db.user.update.mock.calls[0]![0]).toMatchObject({
      where: { id: "u2" },
      data: { name: input.name, email: "carol@example.com" },
    });
    expect(db.account.updateMany).not.toHaveBeenCalled();
  });

  it("changes the password in the same transaction as the update", async () => {
    db.user.findUnique.mockResolvedValueOnce(agent).mockResolvedValueOnce(null);
    db.user.update.mockReturnValue(Promise.resolve(agent));
    db.account.updateMany.mockReturnValue(Promise.resolve({ count: 1 }));

    const res = await request(usersRouter, "PUT", "/u2", input);

    expect(res.status).toBe(200);
    const { where, data } = db.account.updateMany.mock.calls[0]![0];
    expect(where).toEqual({ userId: "u2", providerId: "credential" });
    expect(data.password).not.toBe(input.password);
    const [queries] = db.$transaction.mock.calls[0]!;
    expect(queries).toContain(db.user.update.mock.results[0]!.value);
    expect(queries).toContain(db.account.updateMany.mock.results[0]!.value);
  });

  it("lets a user keep their own email", async () => {
    db.user.findUnique.mockResolvedValueOnce(agent).mockResolvedValueOnce(agent);
    db.user.update.mockResolvedValue(agent);

    const res = await request(usersRouter, "PUT", "/u2", { ...input, password: "" });

    expect(res.status).toBe(200);
    expect(db.user.update).toHaveBeenCalled();
  });

  it("rejects another user's email with 409", async () => {
    db.user.findUnique.mockResolvedValueOnce(agent).mockResolvedValueOnce({ id: "u9" });

    const res = await request(usersRouter, "PUT", "/u2", input);

    expect(res.status).toBe(409);
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it.each([
    ["doesn't exist", null],
    ["was deleted", { ...agent, deletedAt: new Date() }],
  ])("returns 404 when the user %s", async (_label, user) => {
    db.user.findUnique.mockResolvedValue(user);

    const res = await request(usersRouter, "PUT", "/u2", input);

    expect(res.status).toBe(404);
    expect(db.user.update).not.toHaveBeenCalled();
  });
});
