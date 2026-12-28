import { afterEach, describe, expect, it, mock } from "bun:test";
import type { Request, Response } from "express";
import { requireAdmin } from "./require-admin";
import { requireWebhookSecret } from "./require-webhook-secret";

// Runs a middleware on a fake request and records what it did.
function run(
  middleware: (req: Request, res: Response, next: () => void) => void,
  req: Partial<Request>,
) {
  const result = { status: 0, body: undefined as unknown, nextCalled: false };
  const res = {
    status(code: number) {
      result.status = code;
      return res;
    },
    json(body: unknown) {
      result.body = body;
      return res;
    },
  } as unknown as Response;
  middleware({ headers: {}, query: {}, ...req } as Request, res, () => {
    result.nextCalled = true;
  });
  return result;
}

describe("requireAdmin", () => {
  it("lets an admin through", () => {
    expect(run(requireAdmin, { user: { role: "admin" } } as never).nextCalled).toBe(true);
  });

  it("rejects an agent with 403", () => {
    const result = run(requireAdmin, { user: { role: "agent" } } as never);
    expect(result).toMatchObject({ status: 403, nextCalled: false });
  });
});

describe("requireWebhookSecret", () => {
  const secret = process.env.WEBHOOK_SECRET;
  afterEach(() => {
    process.env.WEBHOOK_SECRET = secret;
  });

  it("accepts the secret in the header", () => {
    const result = run(requireWebhookSecret, { headers: { "x-webhook-secret": secret } });
    expect(result.nextCalled).toBe(true);
  });

  it("accepts the secret in the query string", () => {
    const result = run(requireWebhookSecret, { query: { secret } });
    expect(result.nextCalled).toBe(true);
  });

  it.each([
    ["no secret", {}],
    ["a wrong secret in the header", { headers: { "x-webhook-secret": "wrong" } }],
    ["a wrong secret in the query string", { query: { secret: "wrong" } }],
  ])("rejects %s with 401", (_label, req) => {
    const result = run(requireWebhookSecret, req as Partial<Request>);
    expect(result).toMatchObject({ status: 401, nextCalled: false });
  });

  it("fails with 500 when no secret is configured", () => {
    delete process.env.WEBHOOK_SECRET;
    const result = run(requireWebhookSecret, { headers: { "x-webhook-secret": "" } });
    expect(result).toMatchObject({ status: 500, nextCalled: false });
  });
});
