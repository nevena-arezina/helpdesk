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

test.describe("Tickets page - server-side sorting", () => {
  test("sorts rows by subject ascending then descending via the header", async ({ page, request }) => {
    // Shared unique prefix isolates our rows from other parallel tests' tickets.
    const prefix = uid();
    // Created in non-alphabetical order so the default (newest first) differs from both sorts.
    for (const name of ["Charlie", "Alpha", "Bravo"]) {
      await createTicket(request, { subject: `${prefix} ${name}` });
    }

    await loginAsAgent(page);
    await page.goto("/tickets");
    const ours = page.getByRole("row").filter({ hasText: prefix });
    await expect(ours).toHaveCount(3);

    const names = async () =>
      (await ours.allInnerTexts()).map((t) => /Alpha|Bravo|Charlie/.exec(t)![0]);

    const subjectHeader = page.getByRole("columnheader", { name: "Subject" });
    await page.getByRole("button", { name: "Subject" }).click();
    await expect(subjectHeader).toHaveAttribute("aria-sort", "ascending");
    await expect.poll(names).toEqual(["Alpha", "Bravo", "Charlie"]);

    await page.getByRole("button", { name: "Subject" }).click();
    await expect(subjectHeader).toHaveAttribute("aria-sort", "descending");
    await expect.poll(names).toEqual(["Charlie", "Bravo", "Alpha"]);
  });

  test("rejects an invalid sortBy with 400 for a signed-in user", async ({ page }) => {
    await loginAsAgent(page);
    const res = await page.request.get("/api/tickets?sortBy=bogus");
    expect(res.status()).toBe(400);
    expect(await res.json()).toHaveProperty("error");
  });
});
