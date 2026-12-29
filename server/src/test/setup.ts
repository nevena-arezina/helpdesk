// Preloaded before every test file (bunfig.toml). Route tests never touch a
// real database, Better Auth or the AI model: all are swapped for mocks here, once, because
// mock.module overrides last for the whole test run.
import { afterEach, mock } from "bun:test";
import type { RequestHandler } from "express";

const fn = () => mock<(...args: any[]) => any>();

// Only the Prisma calls the routes make. Tests set return values per case.
export const db = {
  user: { findMany: fn(), findUnique: fn(), findFirst: fn(), create: fn(), update: fn() },
  ticket: {
    findMany: fn(),
    findUnique: fn(),
    findFirst: fn(),
    count: fn(),
    create: fn(),
    update: fn(),
    updateMany: fn(),
  },
  reply: { findMany: fn(), create: fn() },
  session: { deleteMany: fn() },
  account: { create: fn(), updateMany: fn() },
  // Array form: the queries are already running, so wait for them all.
  $transaction: mock((queries: unknown[]) => Promise.all(queries)),
};

mock.module("../db", () => ({ default: db }));

// The signed-in user. An admin, so admin-only routes can be tested too.
export const currentUser = { id: "admin-1", name: "Admin", role: "admin", deletedAt: null };

const requireAuth: RequestHandler = (req, _res, next) => {
  req.user = currentUser as typeof req.user;
  next();
};
mock.module("../middleware/require-auth", () => ({ requireAuth }));

// Calls to the language model. Tests set what the model "returns".
export const ai = { polishReply: fn() };
mock.module("../lib/ai", () => ai);

afterEach(() => {
  for (const model of [db.user, db.ticket, db.reply, db.session, db.account]) {
    for (const method of Object.values(model)) method.mockReset();
  }
  db.$transaction.mockClear();
  ai.polishReply.mockReset();
});
