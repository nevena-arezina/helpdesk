import type { RequestHandler } from "express";

// Inbound webhooks come from the email provider, not a logged-in user, so
// they're authenticated with a shared secret sent in the x-webhook-secret
// header or the ?secret= query param.
export const requireWebhookSecret: RequestHandler = (req, res, next) => {
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret) {
    res.status(500).json({ error: "Webhook secret is not configured" });
    return;
  }

  const provided = req.headers["x-webhook-secret"] || req.query.secret;

  if (provided !== secret) {
    res.status(401).json({ error: "Invalid webhook secret" });
    return;
  }

  next();
};
