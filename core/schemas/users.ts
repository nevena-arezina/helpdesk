import { z } from "zod/v4";

const name = z.string().trim().min(3, "Name must be at least 3 characters");
const email = z.email("Invalid email address");

export const createUserSchema = z.object({
  name,
  email,
  password: z.string().trim().min(8, "Password must be at least 8 characters"),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

// Leave the password blank to keep the current one.
export const updateUserSchema = z.object({
  name,
  email,
  password: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || value.length >= 8,
      "Password must be at least 8 characters",
    ),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;
