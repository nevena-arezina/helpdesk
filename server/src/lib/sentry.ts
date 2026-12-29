import * as Sentry from "@sentry/node";

// Imported first in index.ts, so Sentry is set up before anything else loads.
// Without a DSN (tests, or local setups without Sentry) it stays off.
Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.SENTRY_ENVIRONMENT || "development",
  enabled: !!process.env.SENTRY_DSN,
  tracesSampleRate: 1.0,
});

export default Sentry;
