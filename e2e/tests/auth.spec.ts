import { test, expect } from "@playwright/test";
import { ADMIN, AGENT, login, loginAsAdmin, loginAsAgent } from "../fixtures/auth";

// Real sessions and redirects only. Form validation and error messages are
// covered by component tests, and access rules by server unit tests.

test("redirects an unauthenticated user to /login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL("/login");
});

test("logs in, keeps the session across a reload, and signs out", async ({ page }) => {
  await loginAsAdmin(page);
  await expect(page.getByText(ADMIN.name, { exact: true })).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL("/");
  await expect(page.getByText(ADMIN.name, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
  await page.goto("/");
  await expect(page).toHaveURL("/login");
});

test("redirects an agent away from the admin-only users page", async ({ page }) => {
  await loginAsAgent(page);
  await expect(page.getByRole("link", { name: "Users" })).toHaveCount(0);
  await page.goto("/users");
  await expect(page).toHaveURL("/");
});

test("GET /api/me returns the signed-in user, and 401 without a session", async ({ page, request }) => {
  expect((await request.get("/api/me")).status()).toBe(401);

  await loginAsAgent(page);
  const res = await page.request.get("/api/me");
  expect(res.status()).toBe(200);
  expect((await res.json()).user).toMatchObject({ email: AGENT.email, role: "agent" });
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
