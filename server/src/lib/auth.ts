import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { Role } from "core/constants/role.ts";
import prisma from "../db";

export const auth = betterAuth({
  basePath: "/api/auth",
  trustedOrigins: process.env.TRUSTED_ORIGINS?.split(",") ?? [],
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  advanced: {
    ipAddress: {
      // Railway's proxy puts the visitor's IP in X-Real-IP (see index.ts).
      ipAddressHeaders: ["x-real-ip"],
    },
  },
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: Role.agent,
        input: false,
      },
      deletedAt: {
        type: "date",
        required: false,
        input: false,
      },
    },
  },
  databaseHooks: {
    session: {
      create: {
        // Soft-deleted users keep their password, so block their sign-in here.
        before: async (session) => {
          const user = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { deletedAt: true },
          });
          if (!user || user.deletedAt) {
            throw new APIError("UNAUTHORIZED", {
              message: "Invalid email or password",
            });
          }
        },
      },
    },
  },
});
