import { test, expect } from "@playwright/test";
import { loginAsAgent } from "../fixtures/auth";

// The users API behind real sessions: route logic is unit-tested with auth
// mocked, so this checks the real auth and admin guards are in front of it.

const endpoints = [
  { method: "GET", path: "/api/users" },
  { method: "POST", path: "/api/users" },
  { method: "PUT", path: "/api/users/any-id" },
  { method: "DELETE", path: "/api/users/any-id" },
] as const;

test.describe("Users API access", () => {
  test("rejects requests without a session", async ({ request }) => {
    for (const { method, path } of endpoints) {
      const res = await request.fetch(path, { method, data: {} });
      expect(res.status(), `${method} ${path}`).toBe(401);
    }
  });

  test("rejects agents", async ({ page }) => {
    await loginAsAgent(page);
    for (const { method, path } of endpoints) {
      const res = await page.request.fetch(path, { method, data: {} });
      expect(res.status(), `${method} ${path}`).toBe(403);
    }
  });
});
