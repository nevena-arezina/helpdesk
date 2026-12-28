import { test, expect } from "@playwright/test";
import { ADMIN, AGENT, login, loginAsAdmin, loginAsAgent } from "../fixtures/auth";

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

// Unique per call so parallel tests/workers never collide in the shared test DB.
function uniqueUser(prefix: string) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return { name: `${prefix} ${suffix}`, email: `${prefix}-${suffix}@example.com`, password: "newpassword123" };
}

test.describe("Create user (admin)", () => {
  test("creates a user via the dialog; it persists after reload and can sign in", async ({ page }) => {
    const user = uniqueUser("created");
    await loginAsAdmin(page);
    await page.goto("/users");

    await page.getByRole("button", { name: "New User" }).click();
    const dialog = page.getByRole("dialog", { name: "Create User" });
    await dialog.getByLabel("Name").fill(user.name);
    await dialog.getByLabel("Email").fill(user.email);
    await dialog.getByLabel("Password").fill(user.password);
    await dialog.getByRole("button", { name: "Create User" }).click();

    await expect(dialog).toBeHidden();
    const row = page.getByRole("row", { name: new RegExp(user.email) });
    await expect(row).toContainText(user.name);
    await expect(row).toContainText("agent");

    await page.reload();
    await expect(page.getByRole("row", { name: new RegExp(user.email) })).toContainText("agent");

    // Sign out by dropping the admin session, then log in as the new user.
    await page.context().clearCookies();
    await login(page, user);
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  });

  test("shows the server error when the email already exists (case-insensitive)", async ({ page }) => {
    const user = uniqueUser("dupe");
    await loginAsAdmin(page);
    await page.goto("/users");

    await page.getByRole("button", { name: "New User" }).click();
    const dialog = page.getByRole("dialog", { name: "Create User" });
    await dialog.getByLabel("Name").fill(user.name);
    await dialog.getByLabel("Email").fill(ADMIN.email.toUpperCase());
    await dialog.getByLabel("Password").fill(user.password);
    await dialog.getByRole("button", { name: "Create User" }).click();

    await expect(dialog.getByText("Email already exists")).toBeVisible();
    await expect(dialog).toBeVisible();
  });
});

test.describe("POST /api/users authorization and validation", () => {
  test("returns 401 without a session", async ({ request }) => {
    const user = uniqueUser("anon");
    const res = await request.post("/api/users", { data: user });
    expect(res.status()).toBe(401);
  });

  test("returns 403 for an agent and does not create the user", async ({ page }) => {
    const user = uniqueUser("forbidden");
    await loginAsAgent(page);
    const res = await page.request.post("/api/users", { data: user });
    expect(res.status()).toBe(403);

    // Verify as admin that nothing was created.
    await page.context().clearCookies();
    await login(page, ADMIN);
    await expect(page).toHaveURL("/");
    const list = await page.request.get("/api/users");
    const { users } = await list.json();
    expect(users.map((u: { email: string }) => u.email)).not.toContain(user.email);
  });

  test("returns 400 for an invalid body and 409 for a duplicate email", async ({ page }) => {
    await loginAsAdmin(page);
    const invalid = await page.request.post("/api/users", {
      data: { name: "ab", email: "not-an-email", password: "short" },
    });
    expect(invalid.status()).toBe(400);

    const dupe = await page.request.post("/api/users", {
      data: { ...uniqueUser("dupe-api"), email: AGENT.email },
    });
    expect(dupe.status()).toBe(409);
    expect((await dupe.json()).error).toBe("Email already exists");
  });
});
