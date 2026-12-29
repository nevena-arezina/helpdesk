import { describe, expect, it } from "bun:test";
import { boss, PgBoss } from "../test/setup";

const { startQueue, stopQueue } = await import("./queue");

describe("job queue", () => {
  it("connects to the app's database and logs pg-boss errors", () => {
    expect(PgBoss).toHaveBeenCalledWith({ connectionString: process.env.DATABASE_URL });
    expect(boss.on).toHaveBeenCalledWith("error", expect.any(Function));
  });

  it("starts pg-boss, then registers the classify and auto-resolve workers", async () => {
    await startQueue();

    expect(boss.start).toHaveBeenCalled();
    expect(boss.work.mock.calls.map(([name]) => name)).toEqual(["classify-ticket", "auto-resolve-ticket"]);
  });

  it("stops gracefully, giving running jobs 30 seconds", async () => {
    await stopQueue();

    expect(boss.stop).toHaveBeenCalledWith({ graceful: true, timeout: 30_000 });
  });
});
