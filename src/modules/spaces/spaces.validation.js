import { z } from "zod";
import {
  idParamSchema,
  objectIdSchema,
  paginationQuerySchema,
} from "../../utils/common-validation.js";

const createSpaceSchema = z.object({
  body: z
    .object({
      title: z.string().trim().min(1).max(150),

      description: z.string().trim().min(1),

      category: objectIdSchema,

      city: objectIdSchema,

      district: objectIdSchema,

      address: z.string().trim().min(1),

      area: z.coerce.number().positive(),

      height: z.coerce.number().positive().optional(),

      price_per_day: z.coerce.number().min(0),

      min_booking_days: z.coerce.number().int().positive().optional(),

      amenities: z.preprocess(
        (value) => {
          if (typeof value === "string") {
            try {
              return JSON.parse(value);
            } catch {
              return value.split(",").map((item) => item.trim());
            }
          }

          return value;
        },
        z.array(z.string().trim().min(1)).optional(),
      ),

      longitude: z.coerce.number().min(-180).max(180).optional(),

      latitude: z.coerce.number().min(-90).max(90).optional(),
    })
    .strict(),
});
const updateSpaceSchema = z.object({
  params: idParamSchema.shape.params,
  body: z
    .object({
      title: z.string().trim().min(1).max(150).optional(),
      description: z.string().trim().min(1).optional(),

      category: objectIdSchema.optional(),
      city: objectIdSchema.optional(),
      district: objectIdSchema.optional(),

      address: z.string().trim().min(1).optional(),

      area: z.coerce.number().positive().optional(),
      height: z.coerce.number().min(0).optional(),

      price_per_day: z.coerce.number().min(0).optional(),
      min_booking_days: z.coerce.number().int().positive().optional(),

      amenities: z.preprocess(
        (value) => {
          if (typeof value === "string") {
            try {
              return JSON.parse(value);
            } catch {
              return value.split(",").map((item) => item.trim());
            }
          }
          return value;
        },
        z.array(z.string().trim().min(1)).optional(),
      ),

      longitude: z.coerce.number().min(-180).max(180).optional(),
      latitude: z.coerce.number().min(-90).max(90).optional(),
    })
    .strict(),
});
const updateSpaceStatusSchema = z.object({
  params: idParamSchema.shape.params,
  body: z
    .object({
      status: z.enum(["draft", "published", "archived"]),
    })
    .strict(),
});
const getPublicSpacesSchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(10),

      search: z.string().trim().max(100).optional(),

      category: objectIdSchema.optional(),
      city: objectIdSchema.optional(),
      district: objectIdSchema.optional(),

      min_price: z.coerce.number().min(0).optional(),
      max_price: z.coerce.number().min(0).optional(),

      sort_by: z.enum(["newest", "price_asc", "price_desc"]).default("newest"),
    })
    .strict()
    .refine(
      (data) =>
        data.min_price === undefined ||
        data.max_price === undefined ||
        data.min_price <= data.max_price,
      {
        message: "Minimum price cannot exceed maximum price",
        path: ["min_price"],
      },
    ),
});
const updateSpaceFeaturedSchema = z.object({
  params: idParamSchema.shape.params,
  body: z
    .object({
      is_featured: z.boolean(),
    })
    .strict(),
});
export {
  idParamSchema,
  paginationQuerySchema,
  createSpaceSchema,
  updateSpaceSchema,
  updateSpaceStatusSchema,
  updateSpaceFeaturedSchema,
  getPublicSpacesSchema,
};
