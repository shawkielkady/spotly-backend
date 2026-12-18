import { z } from "zod";
import {
  objectIdSchema,
  paginationQuerySchema,
} from "../../utils/common-validation.js";

export { paginationQuerySchema };

export const createReviewSchema = z.object({
  body: z
    .object({
      booking_id: objectIdSchema,
      rating: z.number().int().min(1).max(5),
      comment: z.string().trim().max(1000).optional(),
    })
    .strict(),
});

export const spaceReviewsQuerySchema = z.object({
  params: z.object({
    spaceId: objectIdSchema,
  }),
  query: paginationQuerySchema.shape.query,
});

export const reviewIdParamSchema = z.object({
  params: z.object({
    reviewId: objectIdSchema,
  }),
});

export const updateReviewVisibilitySchema = z.object({
  params: z.object({
    reviewId: objectIdSchema,
  }),
  body: z
    .object({
      is_visible: z.boolean(),
    })
    .strict(),
});

export const adminReviewsQuerySchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
      is_visible: z.enum(["true", "false"]).optional(),
      rating: z.coerce.number().int().min(1).max(5).optional(),
      space_id: objectIdSchema.optional(),
    })
    .strict(),
});

