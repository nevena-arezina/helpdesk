import { expect, type Page } from "@playwright/test";

// Seeded in the test database (see server/.env.test and server/prisma/seed.ts).
export const ADMIN = { email: "admin@example.com", password: "password123", name: "Admin" };
export const AGENT = { email: "agent@example.com", password: "password123", name: "Agent" };

type Credentials = { email: string; password: string };

export async function login(page: Page, { email, password }: Credentials) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function loginAndWait(page: Page, user: typeof ADMIN) {
  await login(page, user);
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

export const loginAsAdmin = (page: Page) => loginAndWait(page, ADMIN);
export const loginAsAgent = (page: Page) => loginAndWait(page, AGENT);
