import { test, expect } from "@playwright/test";
import { AI_AGENT_ID } from "core/constants/ai-agent.ts";
import { loginAsAgent } from "../fixtures/auth";

// Covers what the unit tests mock out: the real get_ticket_stats SQL function
// feeding the dashboard. A webhook ticket is resolved as the AI agent through
// the API, so the stats must now include it. Other tests share the database in
// parallel, so we assert on lower bounds instead of exact totals.
const headers = { "x-webhook-secret": "test-webhook-secret" };

test("dashboard counts a ticket resolved by the AI", async ({ page, request }) => {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const res = await request.post("http://localhost:3001/api/webhooks/inbound-email", {
    multipart: {
      to: "support@example.com",
      from: `Dash Sender <dash-${id}@example.com>`,
      subject: `Dashboard ${id}`,
      text: "Please help.",
    },
    headers,
  });
  expect(res.status()).toBe(201);
  const { ticket } = await res.json();

  await loginAsAgent(page);

  // Wait for the auto-resolve worker to hand the ticket off, so it can't overwrite our change.
  await expect
    .poll(async () => (await (await page.request.get(`/api/tickets/${ticket.id}`)).json()).status, {
      timeout: 20_000,
    })
    .toBe("open");

  const patch = await page.request.patch(`/api/tickets/${ticket.id}`, {
    data: { status: "resolved", assignedToId: AI_AGENT_ID },
  });
  expect(patch.ok()).toBe(true);

  await page.reload();
  // The card's value: its first paragraph once loaded (the caption comes after
  // it). Positive patterns, so the checks wait for the numbers to arrive.
  const cardValue = (title: string) =>
    page
      .getByText(title, { exact: true })
      .locator("xpath=ancestor::*[@data-slot='card'][1]")
      .locator("p")
      .first();

  const nonZeroCount = /^[1-9][\d,]*$/;
  await expect(cardValue("Total tickets")).toHaveText(nonZeroCount);
  await expect(cardValue("Resolved by AI")).toHaveText(nonZeroCount);
  await expect(cardValue("AI resolution rate")).toHaveText(/^[\d.]*[1-9][\d.]*%$/);
  await expect(cardValue("Avg. resolution time")).toHaveText(/^\d+[dhm]/);
});
