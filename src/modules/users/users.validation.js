import { z } from "zod";

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid user ID");

export const userIdParamSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
});

export const updateProfileSchema = z.object({
  body: z
    .object({
      full_name: z.string().trim().min(2).max(100).optional(),
      phone: z.string().trim().min(10).max(20).optional(),
      avatar: z.string().trim().url("Invalid avatar URL").nullable().optional(),
    })
    .strict()
    .refine(
      (data) =>
        data.full_name !== undefined ||
        data.phone !== undefined ||
        data.avatar !== undefined,
      {
        message: "At least one field (full_name, phone, avatar) must be provided",
      },
    ),
});

export const changePasswordSchema = z.object({
  body: z
    .object({
      current_password: z.string().min(1, "Current password is required"),
      new_password: z
        .string()
        .min(8, "New password must be at least 8 characters")
        .max(64, "New password must be at most 64 characters"),
      password_confirmation: z.string(),
    })
    .strict()
    .refine((data) => data.new_password === data.password_confirmation, {
      message: "Passwords do not match",
      path: ["password_confirmation"],
    })
    .refine((data) => data.current_password !== data.new_password, {
      message: "New password must be different from current password",
      path: ["new_password"],
    }),
});

export const getUsersQuerySchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
      search: z.string().trim().max(100).optional(),
      role: z.enum(["client", "admin"]).optional(),
      is_active: z.enum(["true", "false"]).optional(),
      sort: z
        .enum(["newest", "oldest", "name_asc", "name_desc"])
        .optional(),
    })
    .strict(),
});

