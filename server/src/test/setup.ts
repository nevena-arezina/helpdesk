// Preloaded before every test file (bunfig.toml). Tests never touch a real
// database, Better Auth or pg-boss: all are swapped for mocks here, once,
// because mock.module overrides last for the whole test run.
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
  $queryRaw: fn(),
  // Array form: the queries are already running, so wait for them all.
  // Callback form: the callback gets this mock as its transaction client.
  $transaction: mock((arg: unknown[] | ((tx: unknown) => Promise<unknown>)) =>
    typeof arg === "function" ? arg(db) : Promise.all(arg),
  ),
};

mock.module("../db", () => ({ default: db }));

// A stand-in for pg-boss: no database. Records what the queue code asks of it.
export const boss = {
  on: mock(),
  start: mock(async () => {}),
  stop: mock(async () => {}),
  createQueue: mock(async () => {}),
  work: mock(async (_name: string, _handler: (jobs: { data: unknown }[]) => Promise<void>) => "worker-1"),
  send: mock(async () => "job-1"),
};
export const PgBoss = mock(() => boss);
mock.module("pg-boss", () => ({ PgBoss }));

/** The handler a worker registered for the queue, to run jobs through it. */
export function workerFor(queue: string) {
  const call = boss.work.mock.calls.find(([name]) => name === queue);
  if (!call) throw new Error(`No worker registered for ${queue}`);
  return call[1];
}

// The signed-in user. An admin, so admin-only routes can be tested too.
export const currentUser = { id: "admin-1", name: "Admin", role: "admin", deletedAt: null };

const requireAuth: RequestHandler = (req, _res, next) => {
  req.user = currentUser as typeof req.user;
  next();
};
mock.module("../middleware/require-auth", () => ({ requireAuth }));

afterEach(() => {
  for (const model of [db.user, db.ticket, db.reply, db.session, db.account]) {
    for (const method of Object.values(model)) method.mockReset();
  }
  db.$queryRaw.mockReset();
  db.$transaction.mockClear();
  // Call history only: the fake's behaviour stays.
  for (const method of Object.values(boss)) method.mockClear();
});
