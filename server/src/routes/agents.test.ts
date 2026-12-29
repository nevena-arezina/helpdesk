import { describe, expect, it } from "bun:test";
import { db } from "../test/setup";
import { request } from "../test/request";
import agentsRouter from "./agents";

describe("GET /api/agents", () => {
  it("lists users who haven't been deleted, except the AI, by name, with only id and name", async () => {
    const agents = [
      { id: "u1", name: "Agent Smith" },
      { id: "u2", name: "Jane Doe" },
    ];
    db.user.findMany.mockResolvedValue(agents);

    const res = await request(agentsRouter, "GET", "/");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ agents });
    expect(db.user.findMany).toHaveBeenCalledWith({
      where: { deletedAt: null, id: { not: "ai-agent" } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
  });
});
