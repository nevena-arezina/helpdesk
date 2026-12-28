import { test, expect } from "@playwright/test";
import { ADMIN, AGENT, loginAsAdmin, loginAsAgent } from "../fixtures/auth";

// Redirects for /users (signed out, agent) are already covered in auth.spec.ts.
// These tests cover the full-stack data flow: DB -> GET /api/users -> table.

test.describe("Users page (admin)", () => {
  test("lists the seeded users with their roles after navigating via the nav link", async ({ page }) => {
    await loginAsAdmin(page);
    await page.getByRole("link", { name: "Users" }).click();
    await expect(page).toHaveURL("/users");
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();

    const adminRow = page.getByRole("row", { name: new RegExp(ADMIN.email) });
    await expect(adminRow).toContainText(ADMIN.name);
    await expect(adminRow).toContainText("admin");

    const agentRow = page.getByRole("row", { name: new RegExp(AGENT.email) });
    await expect(agentRow).toContainText(AGENT.name);
    await expect(agentRow).toContainText("agent");
  });

  test("still lists users after a reload", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto("/users");
    await page.reload();
    await expect(page).toHaveURL("/users");
    await expect(page.getByRole("cell", { name: ADMIN.email })).toBeVisible();
    await expect(page.getByRole("cell", { name: AGENT.email })).toBeVisible();
  });
});

test.describe("GET /api/users authorization", () => {
  test("returns 401 without a session", async ({ request }) => {
    expect((await request.get("/api/users")).status()).toBe(401);
  });

  test("returns 403 for an agent and does not leak user data", async ({ page }) => {
    await loginAsAgent(page);
    const res = await page.request.get("/api/users");
    expect(res.status()).toBe(403);
    expect(await res.text()).not.toContain(ADMIN.email);
  });

  test("returns users for an admin without sensitive fields", async ({ page }) => {
    await loginAsAdmin(page);
    const res = await page.request.get("/api/users");
    expect(res.status()).toBe(200);
    const { users } = await res.json();
    expect(users.map((u: { email: string }) => u.email)).toEqual(
      expect.arrayContaining([ADMIN.email, AGENT.email]),
    );
    for (const user of users) {
      expect(Object.keys(user).sort()).toEqual(["createdAt", "email", "id", "name", "role"]);
    }
  });
});
