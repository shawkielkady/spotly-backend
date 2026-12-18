import { z } from "zod";
import {
  objectIdSchema,
  paginationQuerySchema,
} from "../../utils/common-validation.js";

export const createBookingSchema = z.object({
  body: z
    .object({
      space_id: objectIdSchema,
      start_date: z.coerce.date(),
      end_date: z.coerce.date(),
    })
    .strict()
    .refine((data) => data.end_date > data.start_date, {
      message: "End date must be after start date",
      path: ["end_date"],
    }),
});

export const bookingIdParamSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
});

export const bookingListQuerySchema = paginationQuerySchema;

export const rejectBookingSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  body: z
    .object({
      rejection_reason: z.string().trim().min(3).max(500),
    })
    .strict(),
});
