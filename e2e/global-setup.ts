import { execSync } from "child_process";
import path from "path";
import dotenv from "dotenv";

export default function globalSetup() {
  const envPath = path.resolve(__dirname, "../server/.env.test");
  const env = dotenv.config({ path: envPath });

  if (env.error) {
    throw new Error(`Could not load ${envPath}: ${env.error.message}`);
  }

  // The reset below drops every table, so refuse to run against anything
  // that isn't clearly a test database.
  const databaseUrl = env.parsed?.DATABASE_URL ?? "";
  const databaseName = databaseUrl ? new URL(databaseUrl).pathname.slice(1) : "";
  if (!databaseName.endsWith("_test")) {
    throw new Error(
      `Refusing to reset "${databaseName || "(no DATABASE_URL)"}": the test database name must end with "_test"`
    );
  }

  console.log(`Resetting test database ${databaseName}...`);

  const serverDir = path.resolve(__dirname, "../server");
  const execEnv = {
    ...process.env,
    ...env.parsed,
    PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION: "Yes",
  };

  execSync("bunx prisma migrate reset --force", {
    cwd: serverDir,
    stdio: "inherit",
    env: execEnv,
  });

  console.log("Running seed...");

  execSync("bun prisma/seed.ts", {
    cwd: serverDir,
    stdio: "inherit",
    env: execEnv,
  });

  console.log("Test database ready.");
}
