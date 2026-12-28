import { test, expect, type APIRequestContext } from "@playwright/test";
import type { InboundEmailInput } from "core/schemas/tickets.ts";
import { loginAsAdmin, loginAsAgent } from "../fixtures/auth";
import { createTicketsInDb } from "../fixtures/db";
import { createUserViaApi, uniqueUser } from "../fixtures/users";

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
  const { ticket } = await res.json();
  return { ...data, id: ticket.id as number };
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
    // Narrow to our row so it is on page 1 despite parallel tests' tickets.
    await page.getByRole("searchbox", { name: "Search tickets" }).fill(ticket.subject);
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
    await page.getByRole("searchbox", { name: "Search tickets" }).fill(ticket.subject);
    await expect(page.getByRole("row").filter({ hasText: ticket.subject })).toBeVisible();
  });

  test("lists the newest ticket before an older one", async ({ page, request }) => {
    const prefix = uid();
    const older = await createTicket(request, { subject: `${prefix} older` });
    const newer = await createTicket(request, { subject: `${prefix} newer` });

    await loginAsAdmin(page);
    await page.goto("/tickets");
    // Narrow to our rows so they stay on page 1 despite parallel tests' tickets.
    await page.getByRole("searchbox", { name: "Search tickets" }).fill(prefix);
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
    // Narrow to our rows so they all land on page 1 despite parallel tests' tickets.
    await page.getByRole("searchbox", { name: "Search tickets" }).fill(prefix);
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

test.describe("Tickets page - server-side filtering", () => {
  test("filters by status and category, then clears the filters", async ({ page }) => {
    // Statuses/categories can't be set via the webhook, so insert rows directly.
    const prefix = uid();
    const subject = (n: string) => `${prefix} ${n}`;
    await createTicketsInDb([
      { subject: subject("OpenTech"), status: "open", category: "technical_question" },
      { subject: subject("OpenRefund"), status: "open", category: "refund_request" },
      { subject: subject("ResolvedTech"), status: "resolved", category: "technical_question" },
      { subject: subject("ClosedGeneral"), status: "closed", category: "general_question" },
    ]);

    await loginAsAgent(page);
    await page.goto("/tickets");
    const row = (n: string) => page.getByRole("row").filter({ hasText: subject(n) });
    // Narrow to our rows so they all land on page 1 despite parallel tests' tickets.
    const search = page.getByRole("searchbox", { name: "Search tickets" });
    await search.fill(prefix);
    await expect(row("OpenTech")).toBeVisible();
    await expect(row("ClosedGeneral")).toBeVisible();

    await page.getByRole("combobox", { name: "Filter by status" }).click();
    await page.getByRole("option", { name: "Open", exact: true }).click();
    await expect(row("OpenTech")).toBeVisible();
    await expect(row("OpenRefund")).toBeVisible();
    await expect(row("ResolvedTech")).toHaveCount(0);
    await expect(row("ClosedGeneral")).toHaveCount(0);

    await page.getByRole("combobox", { name: "Filter by category" }).click();
    await page.getByRole("option", { name: "Technical question" }).click();
    await expect(row("OpenTech")).toBeVisible();
    await expect(row("OpenRefund")).toHaveCount(0);

    // "Clear filters" also clears the search, so re-narrow to check all of ours are back.
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(search).toHaveValue("");
    await search.fill(prefix);
    for (const n of ["OpenTech", "OpenRefund", "ResolvedTech", "ClosedGeneral"]) {
      await expect(row(n)).toBeVisible();
    }
  });

  test("rejects an invalid status with 400 for a signed-in user", async ({ page }) => {
    await loginAsAgent(page);
    const res = await page.request.get("/api/tickets?status=bogus");
    expect(res.status()).toBe(400);
    expect(await res.json()).toHaveProperty("error");
  });
});

test.describe("Tickets page - search", () => {
  test("finds tickets by subject, sender name or sender email, then clears the search", async ({ page, request }) => {
    // Lowercase token is stored; the search box gets it uppercased to prove case-insensitivity.
    const token = `tok${uid().replace(/[^a-z0-9]/gi, "")}`.toLowerCase();
    // All four share a group prefix in the subject, used to re-narrow after clearing.
    const group = `grp${token}x`.replace(token, uid().replace(/[^a-z0-9]/gi, "").toLowerCase());
    const inSubject = await createTicket(request, { subject: `${group} has ${token}` });
    const inName = await createTicket(request, { subject: `${group} name`, fromName: `Name ${token}` });
    const inEmail = await createTicket(request, { subject: `${group} email`, from: `${token}@example.com` });
    const other = await createTicket(request, { subject: `${group} other` });

    await loginAsAgent(page);
    await page.goto("/tickets");
    const row = (subject: string) => page.getByRole("row").filter({ hasText: subject });
    const search = page.getByRole("searchbox", { name: "Search tickets" });
    await search.fill(group);
    await expect(row(other.subject)).toBeVisible();

    await search.fill(token.toUpperCase());
    for (const t of [inSubject, inName, inEmail]) {
      await expect(row(t.subject)).toBeVisible();
    }
    await expect(row(other.subject)).toHaveCount(0);

    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(search).toHaveValue("");
    await search.fill(group);
    for (const t of [inSubject, inName, inEmail, other]) {
      await expect(row(t.subject)).toBeVisible();
    }
  });

  test("treats underscore in the search as a literal character", async ({ page, request }) => {
    const id = uid();
    const literal = await createTicket(request, { subject: `${id}_x` });
    const lookalike = await createTicket(request, { subject: `${id}ax` });

    await loginAsAgent(page);
    const res = await page.request.get(`/api/tickets?search=${encodeURIComponent(`${id}_x`)}`);
    expect(res.status()).toBe(200);
    const subjects = ((await res.json()).tickets as { subject: string }[]).map((t) => t.subject);
    expect(subjects).toContain(literal.subject);
    expect(subjects).not.toContain(lookalike.subject);
  });

  test("rejects a search over 200 characters with 400 for a signed-in user", async ({ page }) => {
    await loginAsAgent(page);
    const res = await page.request.get(`/api/tickets?search=${"a".repeat(201)}`);
    expect(res.status()).toBe(400);
    expect(await res.json()).toHaveProperty("error");
  });
});

test.describe("Tickets page - pagination", () => {
  test("shows 10 tickets per page and moves to the next page", async ({ page, request }) => {
    const token = `pg${uid().replace(/[^a-z0-9]/gi, "")}`.toLowerCase();
    for (let i = 0; i < 12; i++) {
      await createTicket(request, { subject: `${token} ticket ${i}` });
    }

    await loginAsAgent(page);
    await page.goto("/tickets");
    await page.getByRole("searchbox", { name: "Search tickets" }).fill(token);

    const ours = page.getByRole("row").filter({ hasText: token });
    await expect(ours).toHaveCount(10);
    await expect(page.getByText("Showing 1–10 of 12")).toBeVisible();
    await expect(page.getByText("Page 1 of 2")).toBeVisible();

    await page.getByRole("button", { name: "Next page" }).click();
    await expect(ours).toHaveCount(2);
    await expect(page.getByText("Page 2 of 2")).toBeVisible();
  });
});

test.describe("Ticket detail page", () => {
  test("opens a ticket from the list and returns to the list", async ({ page, request }) => {
    const ticket = await createTicket(request, { body: `Detail body ${uid()}` });

    await loginAsAgent(page);
    await page.goto("/tickets");
    // Narrow to our row so it is on page 1 despite parallel tests' tickets.
    await page.getByRole("searchbox", { name: "Search tickets" }).fill(ticket.subject);
    await page.getByRole("link", { name: ticket.subject }).click();

    await expect(page).toHaveURL(/\/tickets\/\d+$/);
    await expect(page.getByRole("heading", { name: ticket.subject })).toBeVisible();
    await expect(page.getByText(ticket.body)).toBeVisible();

    await page.getByRole("link", { name: "Back to tickets" }).click();
    await expect(page).toHaveURL("/tickets");
    await expect(page.getByRole("heading", { name: "Tickets", level: 1 })).toBeVisible();
  });

  test("assigns a ticket to a user and keeps the assignment after reload", async ({ page, request }) => {
    const ticket = await createTicket(request);

    await loginAsAgent(page);
    await page.goto("/tickets");
    await page.getByRole("searchbox", { name: "Search tickets" }).fill(ticket.subject);
    await page.getByRole("link", { name: ticket.subject }).click();
    await expect(page).toHaveURL(/\/tickets\/\d+$/);

    const assignee = page.getByRole("combobox", { name: "Assigned to" });
    await assignee.click();
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === "PATCH" && r.url().includes("/api/tickets/") && r.ok()),
      page.getByRole("option", { name: "Agent" }).click(),
    ]);
    await expect(assignee).toHaveText(/^Agent/);

    await page.reload();
    await expect(page.getByRole("combobox", { name: "Assigned to" })).toHaveText(/^Agent/);
  });

  test("unassigns a ticket when its assignee is deleted", async ({ page, request }) => {
    const ticket = await createTicket(request);
    const user = uniqueUser("assignee");

    await loginAsAdmin(page);
    await createUserViaApi(page, user);

    await page.goto("/tickets");
    await page.getByRole("searchbox", { name: "Search tickets" }).fill(ticket.subject);
    await page.getByRole("link", { name: ticket.subject }).click();
    await expect(page).toHaveURL(/\/tickets\/\d+$/);
    const ticketUrl = page.url();

    const assignee = page.getByRole("combobox", { name: "Assigned to" });
    await assignee.click();
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === "PATCH" && r.url().includes("/api/tickets/") && r.ok()),
      page.getByRole("option", { name: user.name }).click(),
    ]);
    await expect(assignee).toHaveText(new RegExp(`^${user.name}`));

    await page.goto("/users");
    await page.getByRole("button", { name: `Delete ${user.name}`, exact: true }).click();
    const dialog = page.getByRole("alertdialog", { name: "Delete User" });
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(dialog).toBeHidden();

    await page.goto(ticketUrl);
    await expect(page.getByRole("combobox", { name: "Assigned to" })).toHaveText(/^Unassigned/);
  });

  test("updates a ticket's status and category and keeps them after reload", async ({ page, request }) => {
    const ticket = await createTicket(request);

    await loginAsAgent(page);
    await page.goto("/tickets");
    await page.getByRole("searchbox", { name: "Search tickets" }).fill(ticket.subject);
    await page.getByRole("link", { name: ticket.subject }).click();
    await expect(page).toHaveURL(/\/tickets\/\d+$/);

    const isPatch = (r: { request(): { method(): string }; url(): string; ok(): boolean }) =>
      r.request().method() === "PATCH" && r.url().includes("/api/tickets/") && r.ok();

    const status = page.getByRole("combobox", { name: "Status" });
    await status.click();
    await Promise.all([page.waitForResponse(isPatch), page.getByRole("option", { name: "Resolved" }).click()]);
    await expect(status).toHaveText(/^Resolved/);

    const category = page.getByRole("combobox", { name: "Category" });
    await category.click();
    await Promise.all([page.waitForResponse(isPatch), page.getByRole("option", { name: "Refund request" }).click()]);
    await expect(category).toHaveText(/^Refund request/);

    await page.reload();
    await expect(page.getByRole("combobox", { name: "Status" })).toHaveText(/^Resolved/);
    await expect(page.getByRole("combobox", { name: "Category" })).toHaveText(/^Refund request/);

    // The list reflects the change too.
    await page.getByRole("link", { name: "Back to tickets" }).click();
    await expect(page).toHaveURL("/tickets");
    await page.getByRole("searchbox", { name: "Search tickets" }).fill(ticket.subject);
    await expect(page.getByRole("row").filter({ hasText: ticket.subject })).toContainText("Resolved");
  });
});

test.describe("Ticket replies", () => {
  test("an agent sends a reply that stays in the thread after reload", async ({ page, request }) => {
    const ticket = await createTicket(request);
    const reply = `Agent reply ${uid()}`;

    await loginAsAgent(page);
    await page.goto(`/tickets/${ticket.id}`);
    await page.getByLabel("Reply").fill(reply);
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/replies") && r.ok()),
      page.getByRole("button", { name: "Send Reply" }).click(),
    ]);

    const item = () => page.getByRole("list", { name: "Replies" }).getByRole("listitem").filter({ hasText: reply });
    // The test agent's name is "Agent": once as the name, once as the badge.
    await expect(item().getByText("Agent", { exact: true })).toHaveCount(2);
    await page.reload();
    await expect(item().getByText("Agent", { exact: true })).toHaveCount(2);
  });

  test("a follow-up email to the webhook appears as a customer reply", async ({ page, request }) => {
    const { id, ...email } = await createTicket(request, { fromName: "Follow-up Fiona" });
    const followUp = `Customer follow-up ${uid()}`;
    const res = await request.post(ENDPOINT, {
      data: { ...email, subject: `Re: ${email.subject}`, body: followUp },
      headers,
    });
    expect(res.status()).toBe(200);

    await loginAsAgent(page);
    await page.goto(`/tickets/${id}`);
    const item = page.getByRole("list", { name: "Replies" }).getByRole("listitem").filter({ hasText: followUp });
    await expect(item).toContainText("Follow-up Fiona");
    await expect(item.getByText("Customer", { exact: true })).toBeVisible();
  });
});
