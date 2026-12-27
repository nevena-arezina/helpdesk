import express from "express";
import { toNodeHandler } from "better-auth/node";
import prisma from "./db";
import { auth } from "./lib/auth";
import { requireAuth } from "./middleware/require-auth";

const app = express();
const port = Number(process.env.PORT) || 3000;

// Mount Better Auth handler BEFORE express.json()
// Better Auth parses its own request bodies
// toNodeHandler returns a promise; must be caught for Express 5
app.all("/api/auth/{*any}", (req, res, next) => {
  toNodeHandler(auth)(req, res).catch(next);
});

app.use(express.json());

app.get("/api/health", async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ status: "ok", database: "connected" });
});

app.get("/api/me", requireAuth, (req, res) => {
  res.json({ user: req.user, session: req.session });
});

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
