import { z } from "zod";
import { objectIdSchema } from "../../utils/common-validation.js";

export const bookingIdParamSchema = z.object({
  params: z.object({
    bookingId: objectIdSchema,
  }),
});

export const submitPaymentSchema = z.object({
  params: z.object({
    bookingId: objectIdSchema,
  }),

  body: z
    .object({
      sender_name: z.string().trim().max(100).optional(),
      sender_phone: z.string().trim().max(20).optional(),
    })
    .strict(),
});

export const rejectPaymentSchema = z.object({
  params: z.object({
    paymentId: objectIdSchema,
  }),

  body: z
    .object({
      rejection_reason: z.string().trim().min(3).max(500),
    })
    .strict(),
});
export const paymentIdParamSchema = z.object({
  params: z.object({
    paymentId: objectIdSchema,
  }),
});
