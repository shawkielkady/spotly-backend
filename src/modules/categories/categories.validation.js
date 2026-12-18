import { z } from "zod";
import {
  idParamSchema,
  paginationQuerySchema,
  slugSchema,
} from "../../utils/common-validation.js";

export { idParamSchema, paginationQuerySchema };

export const createCategorySchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(2).max(100),
      slug: slugSchema,
      description: z.string().trim().max(500).optional(),
      icon: z.string().trim().min(1).max(255).nullable().optional(),
      sort_order: z.coerce.number().int().min(0).optional(),
    })
    .strict(),
});

export const updateCategorySchema = z.object({
  params: idParamSchema.shape.params,
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      slug: slugSchema.optional(),
      description: z.string().trim().max(500).optional(),
      icon: z.string().trim().min(1).max(255).nullable().optional(),
      sort_order: z.coerce.number().int().min(0).optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided for update",
    }),
});

