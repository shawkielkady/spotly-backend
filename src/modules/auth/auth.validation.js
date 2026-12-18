import { z } from "zod";

const registerBodySchema = z
  .object({
    full_name: z.string().trim().min(2).max(100),

    email: z.string().trim().email().toLowerCase(),

    phone: z.string().trim().min(10).max(20),

    password: z.string().min(8).max(64),

    password_confirmation: z.string(),

    agreed_terms: z.boolean().refine((value) => value === true),
  })
  .strict()
  .refine((data) => data.password === data.password_confirmation, {
    message: "Passwords do not match",
    path: ["password_confirmation"],
  });

export const registerSchema = z.object({
  body: registerBodySchema,
});

// login

export const loginSchema = z.object({
  body: z
    .object({
      email: z.string().trim().email("Invalid email address").toLowerCase(),

      password: z.string().min(1, "Password is required"),
    })
    .strict(),
});
