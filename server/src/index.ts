import express from "express";
import prisma from "./db";

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(express.json());

app.get("/api/health", async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ status: "ok", database: "connected" });
});

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
