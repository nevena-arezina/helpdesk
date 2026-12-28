import { execFileSync } from "child_process";
import path from "path";
import dotenv from "dotenv";

type Ticket = {
  subject: string;
  status: "open" | "resolved" | "closed";
  category: "general_question" | "technical_question" | "refund_request" | null;
};

// Direct test-DB insert: the webhook always creates open/uncategorised tickets
// and there is no API to change status or category yet.
export function createTicketsInDb(tickets: Ticket[]) {
  const env = dotenv.config({ path: path.resolve(__dirname, "../../server/.env.test"), quiet: true });
  const url = env.parsed?.DATABASE_URL ?? "";
  const dbName = url ? new URL(url).pathname.slice(1) : "";
  if (!dbName.endsWith("_test")) {
    throw new Error(`Refusing to write to "${dbName}": not a test database`);
  }

  execFileSync("bun", [path.resolve(__dirname, "insert-tickets.ts"), JSON.stringify(tickets)], {
    cwd: path.resolve(__dirname, "../../server"),
    env: { ...process.env, DATABASE_URL: url },
    stdio: "inherit",
  });
}
