import { test, expect, type APIRequestContext } from "@playwright/test";
import type { InboundEmailInput } from "core/schemas/tickets.ts";
import { loginAsAdmin, loginAsAgent } from "../fixtures/auth";

// Tickets are created through the real webhook (test API on port 3001),
// then verified in the UI. Rendering details live in component tests.
const ENDPOINT = "http://localhost:3001/api/webhooks/inbound-email";
const headers = { "x-webhook-secret": "test-webhook-secret" };

let counter = 0;
function uid() {
  return `${Date.now()}-${process.pid}-${counter++}-${Math.random().toString(36).slice(2, 8)}`;
}

async function createTicket(request: APIRequestContext, overrides: Partial<InboundEmailInput> = {}) {
  const id = uid();
  const data: InboundEmailInput = {
    from: `sender-${id}@example.com`,
    fromName: "Ticket Sender",
    subject: `Subject ${id}`,
    body: "Hello, I need help.",
    ...overrides,
  };
  const res = await request.post(ENDPOINT, { data, headers });
  expect(res.status()).toBe(201);
  return data;
}

test.describe("Tickets page - access and navigation", () => {
  test("redirects an unauthenticated user from /tickets to login", async ({ page }) => {
    await page.goto("/tickets");
    await expect(page).toHaveURL(/\/login/);
  });

  for (const [role, login] of [["admin", loginAsAdmin], ["agent", loginAsAgent]] as const) {
    test(`${role} can open the tickets page from the nav`, async ({ page }) => {
      await login(page);
      await page.getByRole("link", { name: "Tickets" }).click();
      await expect(page).toHaveURL("/tickets");
      await expect(page.getByRole("heading", { name: "Tickets", level: 1 })).toBeVisible();
    });
  }
});

test.describe("Tickets page - webhook integration", () => {
  test("shows a webhook-created ticket with its sender", async ({ page, request }) => {
    const ticket = await createTicket(request, { fromName: "Webhook Wendy" });
    await loginAsAgent(page);
    await page.goto("/tickets");
    const row = page.getByRole("row").filter({ hasText: ticket.subject });
    await expect(row).toBeVisible();
    await expect(row).toContainText("Webhook Wendy");
    await expect(row).toContainText(ticket.from);
  });

  test("shows a ticket created while the page is open after a reload", async ({ page, request }) => {
    await loginAsAdmin(page);
    await page.goto("/tickets");
    await expect(page.getByRole("heading", { name: "Tickets", level: 1 })).toBeVisible();

    const ticket = await createTicket(request);
    await page.reload();
    await expect(page.getByRole("row").filter({ hasText: ticket.subject })).toBeVisible();
  });

  test("lists the newest ticket before an older one", async ({ page, request }) => {
    const older = await createTicket(request);
    const newer = await createTicket(request);

    await loginAsAdmin(page);
    await page.goto("/tickets");
    await expect(page.getByRole("row").filter({ hasText: older.subject })).toBeVisible();

    const subjects = await page.getByRole("row").allInnerTexts();
    const olderIdx = subjects.findIndex((t) => t.includes(older.subject));
    const newerIdx = subjects.findIndex((t) => t.includes(newer.subject));
    expect(newerIdx).toBeGreaterThan(-1);
    expect(newerIdx).toBeLessThan(olderIdx);
  });
});
