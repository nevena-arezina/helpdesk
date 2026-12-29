import { test, expect, type APIRequestContext, type Page } from "@playwright/test";
import type { InboundEmailInput } from "core/schemas/tickets.ts";
import { loginAsAgent } from "../fixtures/auth";

// Full-stack flows only: tickets come in through the real webhook (test API on
// port 3001) and changes are checked after a reload. Sorting, filtering,
// search, pagination and rendering are covered by component and unit tests.
const ENDPOINT = "http://localhost:3001/api/webhooks/inbound-email";
const headers = { "x-webhook-secret": "test-webhook-secret" };

let counter = 0;
function uid() {
  return `${Date.now()}-${process.pid}-${counter++}-${Math.random().toString(36).slice(2, 8)}`;
}

// Maps our email shape to SendGrid Inbound Parse's multipart form fields.
function toSendGridForm({ from, fromName, subject, body, bodyHtml }: InboundEmailInput) {
  return {
    to: "support@example.com",
    from: `${fromName} <${from}>`,
    subject,
    text: body,
    ...(bodyHtml ? { html: bodyHtml } : {}),
  };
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
  const res = await request.post(ENDPOINT, { multipart: toSendGridForm(data), headers });
  expect(res.status()).toBe(201);
  const { ticket } = await res.json();
  return { ...data, id: ticket.id as number };
}

// New tickets are hidden from agents (and overwritten by the auto-resolve
// worker) until the AI hands them off. With no API key in the test env the
// worker sets them to "open" within a few seconds. Needs a logged-in page.
async function waitForHandoff(page: Page, id: number) {
  await expect
    .poll(async () => (await (await page.request.get(`/api/tickets/${id}`)).json()).status, { timeout: 20_000 })
    .toBe("open");
}

test("a webhook-created ticket appears in the list and opens its detail page", async ({ page, request }) => {
  const ticket = await createTicket(request, { fromName: "Webhook Wendy", body: `Detail body ${uid()}` });

  await loginAsAgent(page);
  await waitForHandoff(page, ticket.id);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /^Tickets/ }).click();
  // Narrow to our row so it is on page 1 despite parallel tests' tickets.
  await page.getByRole("searchbox", { name: "Search tickets" }).fill(ticket.subject);
  await expect(page.getByRole("row").filter({ hasText: ticket.subject })).toContainText("Webhook Wendy");

  await page.getByRole("link", { name: ticket.subject }).click();
  await expect(page).toHaveURL(`/tickets/${ticket.id}`);
  await expect(page.getByText(ticket.body)).toBeVisible();

  await page.getByRole("link", { name: "Back to tickets" }).click();
  await expect(page).toHaveURL("/tickets");
});

test("updates a ticket's assignee, status and category, and keeps them after a reload", async ({ page, request }) => {
  const ticket = await createTicket(request);
  await loginAsAgent(page);
  // Otherwise the worker could overwrite the status we set below.
  await waitForHandoff(page, ticket.id);
  await page.goto(`/tickets/${ticket.id}`);

  const isPatch = (r: { request(): { method(): string }; url(): string; ok(): boolean }) =>
    r.request().method() === "PATCH" && r.url().includes("/api/tickets/") && r.ok();
  const choose = async (field: string, option: string) => {
    await page.getByRole("combobox", { name: field }).click();
    await Promise.all([page.waitForResponse(isPatch), page.getByRole("option", { name: option }).click()]);
  };

  await choose("Assigned to", "Agent");
  await choose("Status", "Resolved");
  await choose("Category", "Refund request");

  await page.reload();
  await expect(page.getByRole("combobox", { name: "Assigned to" })).toHaveText(/^Agent/);
  await expect(page.getByRole("combobox", { name: "Status" })).toHaveText(/^Resolved/);
  await expect(page.getByRole("combobox", { name: "Category" })).toHaveText(/^Refund request/);
});

test("an agent's reply stays in the thread after a reload", async ({ page, request }) => {
  const ticket = await createTicket(request);
  const reply = `Agent reply ${uid()}`;

  await loginAsAgent(page);
  await page.goto(`/tickets/${ticket.id}`);
  await page.getByLabel("Reply").fill(reply);
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/replies") && r.ok()),
    page.getByRole("button", { name: "Send Reply" }).click(),
  ]);

  await page.reload();
  const item = page.getByRole("list", { name: "Replies" }).getByRole("listitem").filter({ hasText: reply });
  // The test agent's name is "Agent": once as the name, once as the badge.
  await expect(item.getByText("Agent", { exact: true })).toHaveCount(2);
});

test("a follow-up email to the webhook appears as a customer reply", async ({ page, request }) => {
  const { id, ...email } = await createTicket(request, { fromName: "Follow-up Fiona" });
  const followUp = `Customer follow-up ${uid()}`;
  const res = await request.post(ENDPOINT, {
    multipart: toSendGridForm({ ...email, subject: `Re: ${email.subject}`, body: followUp }),
    headers,
  });
  expect(res.status()).toBe(200);

  await loginAsAgent(page);
  await page.goto(`/tickets/${id}`);
  const item = page.getByRole("list", { name: "Replies" }).getByRole("listitem").filter({ hasText: followUp });
  await expect(item).toContainText("Follow-up Fiona");
  await expect(item.getByText("Customer", { exact: true })).toBeVisible();
});
