# Helpdesk

An AI-powered ticket management system that automatically classifies, responds to, and routes support tickets.

## Features

- Receive support emails and create tickets via SendGrid inbound parse
- AI-powered ticket classification (General Question, Technical Question, Refund Request)
- Automatic resolution of incoming tickets the knowledge base answers; the rest go to agents
- AI-suggested replies and summaries
- One-click AI polishing of agent replies before sending
- One-click AI summary of a ticket and its conversation
- Ticket list with filtering and sorting
- Ticket detail view with reply thread
- User management (admin only)
- Dashboard with stats

## Tech Stack

- **Frontend**: React, TypeScript, Vite, shadcn/ui, TanStack Query
- **Backend**: Express 5, TypeScript, Bun
- **Database**: PostgreSQL, Prisma ORM
- **AI**: Vercel AI SDK with OpenAI GPT and Anthropic Claude Haiku (reply polishing and ticket summaries)
- **Auth**: Better Auth (email/password, database sessions)
- **Job Queue**: pg-boss
- **Error Tracking**: Sentry
- **Email**: SendGrid (inbound + outbound)

## Project Structure

```
client/   - React frontend (Vite)
server/   - Express backend
core/     - Shared code (Zod schemas, types, constants)
e2e/      - Playwright E2E tests
```

## Prerequisites

- [Bun](https://bun.sh) (runtime and package manager)
- PostgreSQL

## Getting Started

1. **Install dependencies**

   ```bash
   bun install
   ```

2. **Set up environment variables**

   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```

   Edit `server/.env` and fill in the required values. At minimum:
   - `DATABASE_URL` - PostgreSQL connection string
   - `BETTER_AUTH_SECRET` - generate with `openssl rand -base64 32`
   - `OPENAI_API_KEY` - for AI features
   - `ANTHROPIC_API_KEY` - for polishing replies and summarizing tickets
   - `SEED_ADMIN_PASSWORD` - password for the admin user created by the seed script

3. **Set up the database**

   ```bash
   cd server
   bunx prisma migrate dev
   bunx prisma generate
   bunx prisma db seed
   ```

4. **Start the dev servers**

   ```bash
   # Terminal 1 - backend
   cd server && bun run dev

   # Terminal 2 - frontend
   cd client && bun run dev
   ```

   The client runs on `http://localhost:5173` and proxies API requests to the server on port 3000.

## Testing

```bash
# Component tests
cd client && bun run test

# E2E tests (requires both servers running)
bunx playwright install  # first time only: downloads the browsers
bun run test:e2e
```

## Deployment (Railway)

The app is configured for single-service deployment on Railway. The Express server serves the built React client as static files in production.

1. **Build the Docker image**

   ```bash
   docker build -t helpdesk .
   ```

2. **Run locally with Docker**

   ```bash
   docker run -p 3000:3000 --env-file server/.env.docker helpdesk
   ```

   `server/.env.docker` holds the same variables as `server/.env`, with two differences: values have no quotes (Docker's `--env-file` keeps them as part of the value), and `DATABASE_URL` uses `host.docker.internal` instead of `localhost` (inside the container, `localhost` is the container itself). Like any `.env` file, it's ignored by git.

3. **Deploy to Railway**

   - Create a new project and link this repo
   - Add a PostgreSQL database
   - Set the required environment variables (see below); reference the database with `DATABASE_URL=${{Postgres.DATABASE_URL}}`
   - Generate a public domain for the service, then set `BETTER_AUTH_URL` and `TRUSTED_ORIGINS` to it
   - Migrations run automatically on every deploy (`prisma migrate deploy`)
   - After the first deploy, seed the users from your machine. Use the Postgres service's `DATABASE_PUBLIC_URL`, because the app's `DATABASE_URL` only works inside Railway's private network. Values set on the command line take precedence over `server/.env`:
     ```bash
     DATABASE_URL="<DATABASE_PUBLIC_URL>" \
     SEED_ADMIN_EMAIL="..." SEED_ADMIN_PASSWORD="..." \
     SEED_AGENT_EMAIL="..." SEED_AGENT_PASSWORD="..." \
     bun run --cwd server prisma db seed
     ```

### Required Environment Variables (Production)

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL connection string (auto-provided by Railway) |
| `BETTER_AUTH_SECRET` | Auth secret key |
| `BETTER_AUTH_URL` | App URL (e.g. `https://yourapp.up.railway.app`) |
| `TRUSTED_ORIGINS` | Same as `BETTER_AUTH_URL` |
| `WEBHOOK_SECRET` | For inbound email webhook verification |
| `ANTHROPIC_API_KEY` | Anthropic API key for the AI features (polishing, summarizing, classifying, auto-resolving) |

Optional: `SENTRY_DSN`, `SENTRY_ENVIRONMENT`

## Acknowledgements

Built while following Mosh Hamedani's [Claude Code](https://codewithmosh.com/p/claude-code) course, which shows how to build and ship a production-ready full-stack app with AI-assisted development.
