import { expect, type Page } from "@playwright/test";

// Unique per call so parallel tests/workers never collide in the shared test DB.
export function uniqueUser(prefix: string) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return { name: `${prefix} ${suffix}`, email: `${prefix}-${suffix}@example.com`, password: "newpassword123" };
}

type TestUser = ReturnType<typeof uniqueUser>;

// Creates a user through the API as the (already logged in) admin,
// so tests never touch the seeded ADMIN/AGENT users.
export async function createUserViaApi(page: Page, user: TestUser) {
  const res = await page.request.post("/api/users", { data: user });
  expect(res.status()).toBe(201);
  return (await res.json()).user as { id: string; name: string; email: string; role: string };
}

// Signs out by dropping the session, then attempts a sign-in and returns whether the API accepted it.
export async function trySignIn(page: Page, creds: { email: string; password: string }) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill(creds.email);
  await page.getByLabel("Password").fill(creds.password);
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/auth/sign-in/email")),
    page.getByRole("button", { name: "Sign in" }).click(),
  ]);
  return response.ok();
}
