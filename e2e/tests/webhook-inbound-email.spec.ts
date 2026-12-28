import { test, expect } from "@playwright/test";
import type { InboundEmailInput } from "core/schemas/tickets.ts";

// API-level tests: there is no ticket UI yet. The test API runs on port 3001.
const ENDPOINT = "http://localhost:3001/api/webhooks/inbound-email";
const SECRET = "test-webhook-secret";
const headers = { "x-webhook-secret": SECRET };

// Unique per call so parallel tests never collide on sender/subject.
let counter = 0;
function uid() {
  return `${Date.now()}-${process.pid}-${counter++}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeEmail(overrides: Partial<InboundEmailInput> = {}): InboundEmailInput {
  const id = uid();
  return {
    from: `sender-${id}@example.com`,
    fromName: "Test Sender",
    subject: `Subject ${id}`,
    body: "Hello, I need help.",
    ...overrides,
  };
}

test.describe("Inbound email webhook - authentication", () => {
  test("rejects a request without a secret", async ({ request }) => {
    const res = await request.post(ENDPOINT, { data: makeEmail() });
    expect(res.status()).toBe(401);
    expect(await res.json()).toEqual({ error: "Invalid webhook secret" });
  });

  test("rejects a wrong secret in the header", async ({ request }) => {
    const res = await request.post(ENDPOINT, {
      data: makeEmail(),
      headers: { "x-webhook-secret": "wrong" },
    });
    expect(res.status()).toBe(401);
  });

  test("rejects a wrong secret in the query string", async ({ request }) => {
    const res = await request.post(`${ENDPOINT}?secret=wrong`, { data: makeEmail() });
    expect(res.status()).toBe(401);
  });

  test("accepts the secret in the header", async ({ request }) => {
    const res = await request.post(ENDPOINT, { data: makeEmail(), headers });
    expect(res.status()).toBe(201);
  });

  test("accepts the secret in the query string", async ({ request }) => {
    const res = await request.post(`${ENDPOINT}?secret=${SECRET}`, { data: makeEmail() });
    expect(res.status()).toBe(201);
  });
});

test.describe("Inbound email webhook - validation", () => {
  for (const field of ["from", "fromName", "subject", "body"] as const) {
    test(`returns 400 when ${field} is missing`, async ({ request }) => {
      const data: Partial<InboundEmailInput> = makeEmail();
      delete data[field];
      const res = await request.post(ENDPOINT, { data, headers });
      expect(res.status()).toBe(400);
      expect(typeof (await res.json()).error).toBe("string");
    });
  }

  test("returns 400 for an invalid sender email", async ({ request }) => {
    const res = await request.post(ENDPOINT, {
      data: makeEmail({ from: "not-an-email" }),
      headers,
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toBe("Invalid email address");
  });

  test("returns 400 for a whitespace-only sender name", async ({ request }) => {
    const res = await request.post(ENDPOINT, {
      data: makeEmail({ fromName: "   " }),
      headers,
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toBe("Sender name is required");
  });

  test("returns 400 for a whitespace-only subject", async ({ request }) => {
    const res = await request.post(ENDPOINT, {
      data: makeEmail({ subject: "   " }),
      headers,
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toBe("Subject is required");
  });

  test("accepts a payload without bodyHtml", async ({ request }) => {
    const res = await request.post(ENDPOINT, { data: makeEmail(), headers });
    expect(res.status()).toBe(201);
    expect((await res.json()).ticket.bodyHtml).toBeNull();
  });
});

test.describe("Inbound email webhook - ticket creation", () => {
  test("creates an open ticket from the email", async ({ request }) => {
    const email = makeEmail({ bodyHtml: "<p>Hello</p>" });
    const res = await request.post(ENDPOINT, { data: email, headers });
    expect(res.status()).toBe(201);
    const { ticket } = await res.json();
    expect(ticket).toMatchObject({
      subject: email.subject,
      body: email.body,
      bodyHtml: "<p>Hello</p>",
      senderName: email.fromName,
      senderEmail: email.from,
      status: "open",
    });
    expect(ticket.id).toBeTruthy();
  });

  for (const prefix of ["Re: ", "RE: ", "Fwd: ", "Re: Fwd: Re: "]) {
    test(`strips the "${prefix.trim()}" prefix from the subject`, async ({ request }) => {
      const base = `Printer ${uid()}`;
      const res = await request.post(ENDPOINT, {
        data: makeEmail({ subject: `${prefix}${base}` }),
        headers,
      });
      expect(res.status()).toBe(201);
      expect((await res.json()).ticket.subject).toBe(base);
    });
  }
});

test.describe("Inbound email webhook - deduplication", () => {
  test("a reply from the same sender returns the existing open ticket", async ({ request }) => {
    const email = makeEmail();
    const first = await request.post(ENDPOINT, { data: email, headers });
    expect(first.status()).toBe(201);
    const { ticket } = await first.json();

    const reply = await request.post(ENDPOINT, {
      data: { ...email, subject: `RE: ${email.subject.toUpperCase()}`, body: "Any update?" },
      headers,
    });
    expect(reply.status()).toBe(200);
    expect((await reply.json()).ticket.id).toBe(ticket.id);
  });

  test("a different sender with the same subject creates a new ticket", async ({ request }) => {
    const email = makeEmail();
    const first = await (await request.post(ENDPOINT, { data: email, headers })).json();

    const other = await request.post(ENDPOINT, {
      data: { ...email, from: `other-${uid()}@example.com` },
      headers,
    });
    expect(other.status()).toBe(201);
    expect((await other.json()).ticket.id).not.toBe(first.ticket.id);
  });

  test("the same sender with a different subject creates a new ticket", async ({ request }) => {
    const email = makeEmail();
    const first = await (await request.post(ENDPOINT, { data: email, headers })).json();

    const other = await request.post(ENDPOINT, {
      data: { ...email, subject: `Another ${uid()}` },
      headers,
    });
    expect(other.status()).toBe(201);
    expect((await other.json()).ticket.id).not.toBe(first.ticket.id);
  });
});
