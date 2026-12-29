# How It Works

## How an email becomes a ticket

1. A customer sends an email to the support address.
2. SendGrid, an email service, receives it.
3. SendGrid sends the email to our server, at `/api/webhooks/inbound-email`. That address is called a **webhook**: a URL another service calls when something happens.
4. The server checks a secret password (`WEBHOOK_SECRET`), so random people can't create tickets.
5. If it's a reply to a ticket that's still open, the email is added to that ticket. If not, the server creates a new ticket.
6. The server hands the slow AI work to the job queue (see the next section).

**Why this doesn't work for real yet:** SendGrid only receives email for a domain you own, and we don't have one set up. The app already has a public URL on Railway, so a domain is the only missing piece.

**How to test it anyway:** pretend to be SendGrid, with the server running locally. To test the deployed app, use its Railway URL instead of `http://localhost:3000`, and the `WEBHOOK_SECRET` set on Railway:

```bash
curl -X POST http://localhost:3000/api/webhooks/inbound-email \
  -H "x-webhook-secret: $WEBHOOK_SECRET" \
  --form-string 'from=Jane Doe <jane@example.com>' \
  --form-string 'to=support@example.com' \
  --form-string "subject=Can't log in" \
  --form-string 'text=I forgot my password.'
```

## Job queues

**The problem:** asking the AI takes a few seconds and sometimes fails. We don't want the email webhook to sit and wait for it.

**The fix:** the webhook writes a note, "this ticket needs the AI", and finishes right away. That note is a **job**. A **worker** picks up the job a moment later and does the slow part.

It's like a restaurant. The waiter writes down your order and hangs it in the kitchen. The cook makes it when they're ready, and the waiter doesn't wait in the kitchen.

- **Queue:** the line of jobs waiting to be done.
- **Job:** one task, like "classify ticket 42".
- **Worker:** the code that does the jobs.
- **Retry:** if a job fails, it's tried again later.

We use **pg-boss** for this. It keeps the jobs in our PostgreSQL database, so we don't need any extra service. Jobs aren't lost if the server restarts.

The app has two queues:

1. **classify-ticket:** the AI picks a category for the ticket. If it fails, it's retried up to 3 times.
2. **auto-resolve-ticket:** the AI tries to answer the ticket using `server/knowledge-base.md`.
   - If it can answer, it adds its reply to the ticket and marks the ticket **resolved**. The reply isn't emailed to the customer: the app doesn't send email yet.
   - If it can't, the ticket becomes **open**, so a human agent handles it.

The queue code is in `server/src/lib/`: `queue.ts`, `classify-ticket.ts` and `auto-resolve-ticket.ts`.

## A ticket's journey

```
new  ──►  processing  ──►  resolved            (the AI answered it)
                     └──►  open  ──►  resolved  ──►  closed
                                    (an agent answered it)
```

- **new:** it just arrived.
- **processing:** the AI is working on it.
- **open:** waiting for a human agent.
- **resolved:** answered.
- **closed:** done for good.

Agents never see `new` or `processing` tickets. Those belong to the AI.

## Logging in

- Agents log in with email and password.
- There's no sign-up page. Accounts are created by the seed script.
- There are two roles: **admin**, who can also manage users, and **agent**.