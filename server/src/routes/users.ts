import { Router } from "express";
import { hashPassword } from "better-auth/crypto";
import { createUserSchema, updateUserSchema } from "core/schemas/users.ts";
import { Role } from "core/constants/role.ts";
import { AI_AGENT_ID } from "core/constants/ai-agent.ts";
import { requireAuth } from "../middleware/require-auth";
import { requireAdmin } from "../middleware/require-admin";
import { validate } from "../lib/validate";
import prisma from "../db";
import type { Prisma } from "../generated/prisma/client";

const router = Router();

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

router.use(requireAuth, requireAdmin);

router.get("/", async (_req, res) => {
  const users = await prisma.user.findMany({
    // The AI agent is left out: it can't sign in, and must not be edited or deleted.
    where: { deletedAt: null, id: { not: AI_AGENT_ID } },
    select: userSelect,
    orderBy: { createdAt: "asc" },
  });
  res.json({ users });
});

router.post("/", async (req, res) => {
  const data = validate(createUserSchema, req.body, res);
  if (!data) return;

  const { name, password } = data;
  // Better Auth lowercases emails on sign-in, so store them the same way.
  const email = data.email.toLowerCase();

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ error: "Email already exists" });
    return;
  }

  const hashedPassword = await hashPassword(password);
  const userId = crypto.randomUUID();
  const now = new Date();

  const [user] = await prisma.$transaction([
    prisma.user.create({
      data: {
        id: userId,
        name,
        email,
        emailVerified: false,
        role: Role.agent,
        createdAt: now,
        updatedAt: now,
      },
      select: userSelect,
    }),
    prisma.account.create({
      data: {
        id: crypto.randomUUID(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: hashedPassword,
        createdAt: now,
        updatedAt: now,
      },
    }),
  ]);

  res.status(201).json({ user });
});

router.put("/:id", async (req, res) => {
  const { id } = req.params;

  const data = validate(updateUserSchema, req.body, res);
  if (!data) return;

  const { name, password } = data;
  const email = data.email.toLowerCase();

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target || target.deletedAt) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.id !== id) {
    res.status(409).json({ error: "Email already exists" });
    return;
  }

  const now = new Date();
  const updateUser = prisma.user.update({
    where: { id },
    data: { name, email, updatedAt: now },
    select: userSelect,
  });

  // A blank password keeps the current one.
  const [user] = password
    ? await prisma.$transaction([
        updateUser,
        prisma.account.updateMany({
          where: { userId: id, providerId: "credential" },
          data: { password: await hashPassword(password), updatedAt: now },
        }),
      ])
    : [await updateUser];

  res.json({ user });
});

// Soft delete: mark the user as deleted, sign them out everywhere and unassign
// their tickets so others can pick them up. The row stays, but the user is
// hidden from the list and can't sign in.
router.delete("/:id", async (req, res) => {
  const { id } = req.params;

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.deletedAt) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  if (user.role === Role.admin) {
    res.status(403).json({ error: "Admin users cannot be deleted" });
    return;
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: { deletedAt: new Date() },
    }),
    prisma.session.deleteMany({ where: { userId: id } }),
    prisma.ticket.updateMany({
      where: { assignedToId: id },
      data: { assignedToId: null },
    }),
  ]);

  res.status(204).end();
});

export default router;
