import { PgBoss } from "pg-boss";
import Sentry from "./sentry";
import { registerClassifyWorker } from "./classify-ticket";
import { registerAutoResolveWorker } from "./auto-resolve-ticket";

// Keeps its jobs in its own "pgboss" schema, which it creates on start.
const boss = new PgBoss({ connectionString: process.env.DATABASE_URL! });

// Without a listener, an error in pg-boss's background work would crash the server.
boss.on("error", (error) => {
  Sentry.captureException(error);
  console.error("Job queue error:", error);
});

export { boss };

export async function startQueue() {
  await boss.start();

  await registerClassifyWorker(boss);
  await registerAutoResolveWorker(boss);

  console.log("Job queue started");
}

/** Lets running jobs finish, for up to 30 seconds, then disconnects. */
export async function stopQueue() {
  await boss.stop({ graceful: true, timeout: 30_000 });
}
