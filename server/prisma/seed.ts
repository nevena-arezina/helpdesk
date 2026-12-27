import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { Role } from "../src/generated/prisma/client";
import { hashPassword } from "better-auth/crypto";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

type SeedUser = {
  name: string;
  role: Role;
  emailVar: string;
  passwordVar: string;
};

const users: SeedUser[] = [
  {
    name: "Admin",
    role: Role.admin,
    emailVar: "SEED_ADMIN_EMAIL",
    passwordVar: "SEED_ADMIN_PASSWORD",
  },
  {
    name: "Agent",
    role: Role.agent,
    emailVar: "SEED_AGENT_EMAIL",
    passwordVar: "SEED_AGENT_PASSWORD",
  },
];

async function seedUser({ name, role, emailVar, passwordVar }: SeedUser) {
  const email = process.env[emailVar];
  const password = process.env[passwordVar];

  if (!email || !password) {
    throw new Error(`${emailVar} and ${passwordVar} must be set in .env`);
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`${name} user ${email} already exists — skipping.`);
    return;
  }

  const hashedPassword = await hashPassword(password);
  const userId = crypto.randomUUID();
  const now = new Date();

  await prisma.$transaction([
    prisma.user.create({
      data: {
        id: userId,
        name,
        email,
        emailVerified: false,
        role,
        createdAt: now,
        updatedAt: now,
      },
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

  console.log(`${name} user ${email} created successfully.`);
}

async function main() {
  for (const user of users) {
    await seedUser(user);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
