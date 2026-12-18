import { z } from "zod";
import {
  idParamSchema,
  objectIdSchema,
  slugSchema,
} from "../../utils/common-validation.js";

export { idParamSchema };

export const getDistrictsQuerySchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
      city_id: objectIdSchema.optional(),
    })
    .strict(),
});

export const createDistrictSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(2).max(100),
      slug: slugSchema,
      city_id: objectIdSchema,
      sort_order: z.coerce.number().int().min(0).optional(),
    })
    .strict(),
});

export const updateDistrictSchema = z.object({
  params: idParamSchema.shape.params,
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      slug: slugSchema.optional(),
      city_id: objectIdSchema.optional(),
      sort_order: z.coerce.number().int().min(0).optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided for update",
    }),
});

