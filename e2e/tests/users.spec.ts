import { test, expect } from "@playwright/test";
import { ADMIN, loginAsAdmin, loginAsAgent } from "../fixtures/auth";

// Server-side access rules for the users API. Happy paths are in
// user-management.spec.ts; page redirects for non-admins are in auth.spec.ts.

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

  test("refuses to delete an admin", async ({ page }) => {
    await loginAsAdmin(page);
    const { users } = await (await page.request.get("/api/users")).json();
    const admin = users.find((u: { email: string }) => u.email === ADMIN.email);

    const res = await page.request.delete(`/api/users/${admin.id}`);
    expect(res.status()).toBe(403);
  });
});
