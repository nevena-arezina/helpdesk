// Runs under Bun (the generated Prisma client is ESM-only, which Playwright's
// CJS loader can't import). Invoked by createTicketsInDb in db.ts.
// Resolved from server/ because @prisma/adapter-pg is only installed there.
import { createRequire } from "module";

const fromServer = createRequire(`${process.cwd()}/`);
const { PrismaPg } = await import(fromServer.resolve("@prisma/adapter-pg"));
const { PrismaClient } = await import("../../server/src/generated/prisma/client");

const url = process.env.DATABASE_URL ?? "";
const dbName = url ? new URL(url).pathname.slice(1) : "";
if (!dbName.endsWith("_test")) {
  throw new Error(`Refusing to write to "${dbName}": not a test database`);
}

const tickets = JSON.parse(process.argv[2]) as { subject: string; status: any; category: any }[];
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
try {
  await prisma.ticket.createMany({
    data: tickets.map((t) => ({
      ...t,
      body: "Inserted directly for filter tests.",
      senderName: "Filter Sender",
      senderEmail: "filter-sender@example.com",
    })),
  });
} finally {
  await prisma.$disconnect();
}
