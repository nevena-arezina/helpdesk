import { test, expect } from "@playwright/test";
import { ADMIN, AGENT, login, loginAsAdmin, loginAsAgent } from "../fixtures/auth";

test.describe("Unauthenticated access", () => {
  for (const path of ["/", "/users", "/does-not-exist"]) {
    test(`redirects ${path} to /login`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL("/login");
      await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    });
  }
});

test.describe("Login", () => {
  test("admin can log in and lands on the dashboard", async ({ page }) => {
    await loginAsAdmin(page);
    await expect(page.getByText(ADMIN.name, { exact: true })).toBeVisible();
  });

  test("agent can log in and lands on the dashboard", async ({ page }) => {
    await loginAsAgent(page);
    await expect(page.getByText(AGENT.name, { exact: true })).toBeVisible();
  });

  test("wrong password keeps the user on /login with an error", async ({ page }) => {
    await login(page, { email: ADMIN.email, password: "wrong-password" });
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page).toHaveURL("/login");
    // No session was created.
    await page.goto("/");
    await expect(page).toHaveURL("/login");
  });

  test("unknown email keeps the user on /login with an error", async ({ page }) => {
    await login(page, { email: "nobody@example.com", password: "password123" });
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page).toHaveURL("/login");
  });

  test("a user can retry successfully after a failed attempt", async ({ page }) => {
    await login(page, { email: AGENT.email, password: "wrong-password" });
    await expect(page.getByRole("alert")).toBeVisible();
    await page.getByLabel("Password").fill(AGENT.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/");
  });

  test("redirects an already logged-in user from /login to the dashboard", async ({ page }) => {
    await loginAsAgent(page);
    await page.goto("/login");
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  });
});

test.describe("Session persistence", () => {
  test("session survives a page reload", async ({ page }) => {
    await loginAsAdmin(page);
    await page.reload();
    await expect(page).toHaveURL("/");
    await expect(page.getByText(ADMIN.name, { exact: true })).toBeVisible();
  });

  test("session is shared with a new page in the same browser context", async ({ page, context }) => {
    await loginAsAgent(page);
    const second = await context.newPage();
    await second.goto("/");
    await expect(second).toHaveURL("/");
    await expect(second.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  });

  test("session is not shared with a separate browser context", async ({ page, browser }) => {
    await loginAsAgent(page);
    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await otherPage.goto("/");
    await expect(otherPage).toHaveURL(/\/login$/);
    await other.close();
  });
});

test.describe("Logout", () => {
  test("signing out returns to /login and protects routes again", async ({ page }) => {
    await loginAsAdmin(page);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/login");

    for (const path of ["/", "/users"]) {
      await page.goto(path);
      await expect(page).toHaveURL("/login");
    }
  });

  test("stays signed out after a reload", async ({ page }) => {
    await loginAsAgent(page);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/login");
    await page.reload();
    await expect(page).toHaveURL("/login");
  });

  test("browser back button does not reveal protected pages after sign out", async ({ page }) => {
    await loginAsAdmin(page);
    await page.getByRole("link", { name: "Users" }).click();
    await expect(page).toHaveURL("/users");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/login");

    await page.goBack();
    await expect(page).toHaveURL("/login");
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  test("signing out in one tab ends the session in another tab on next navigation", async ({ page, context }) => {
    await loginAsAgent(page);
    const second = await context.newPage();
    await second.goto("/");
    await expect(second.getByRole("heading", { name: "Dashboard" })).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/login");

    await second.reload();
    await expect(second).toHaveURL("/login");
  });

  test("a user can log in again after signing out", async ({ page }) => {
    await loginAsAgent(page);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/login");
    await loginAsAdmin(page);
    await expect(page.getByRole("link", { name: "Users" })).toBeVisible();
  });
});

test.describe("Role-based access", () => {
  test("admin sees the Users link and can open /users", async ({ page }) => {
    await loginAsAdmin(page);
    await page.getByRole("link", { name: "Users" }).click();
    await expect(page).toHaveURL("/users");
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
  });

  test("admin can open /users directly and after a reload", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto("/users");
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL("/users");
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
  });

  test("agent has no Users link and is redirected from /users to /", async ({ page }) => {
    await loginAsAgent(page);
    await expect(page.getByRole("link", { name: "Users" })).toHaveCount(0);
    await page.goto("/users");
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  });

  test("unknown path redirects a logged-in user to /", async ({ page }) => {
    await loginAsAgent(page);
    await page.goto("/does-not-exist");
    await expect(page).toHaveURL("/");
  });
});

test.describe("Auth API through the real server", () => {
  test("GET /api/me returns 401 without a session", async ({ request }) => {
    const res = await request.get("/api/me");
    expect(res.status()).toBe(401);
  });

  test("GET /api/me returns the admin user for an authenticated context", async ({ page }) => {
    await loginAsAdmin(page);
    const res = await page.request.get("/api/me");
    expect(res.status()).toBe(200);
    const { user } = await res.json();
    expect(user).toMatchObject({ email: ADMIN.email, name: ADMIN.name, role: "admin" });
    expect(user).not.toHaveProperty("password");
  });

  test("GET /api/me returns the agent user for an authenticated context", async ({ page }) => {
    await loginAsAgent(page);
    const res = await page.request.get("/api/me");
    expect(res.status()).toBe(200);
    const { user } = await res.json();
    expect(user).toMatchObject({ email: AGENT.email, name: AGENT.name, role: "agent" });
  });

  test("GET /api/me returns 401 after signing out", async ({ page }) => {
    await loginAsAgent(page);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/login");
    expect((await page.request.get("/api/me")).status()).toBe(401);
  });

  test("GET /api/me rejects a forged session cookie", async ({ request }) => {
    const res = await request.get("/api/me", {
      headers: { Cookie: "better-auth.session_token=forged.value" },
    });
    expect(res.status()).toBe(401);
  });

  test("sign-up is disabled", async ({ request, page }) => {
    const email = `intruder-${Date.now()}@example.com`;
    const res = await request.post("/api/auth/sign-up/email", {
      data: { email, password: "password123", name: "Intruder" },
    });
    expect(res.ok()).toBe(false);

    // The account must not exist: logging in with it fails.
    await login(page, { email, password: "password123" });
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page).toHaveURL("/login");
  });
});
