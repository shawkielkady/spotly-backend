import { z } from "zod";
import mongoose from "mongoose";
import { objectIdSchema } from "../../utils/common-validation.js";

const complaintStatusEnum = z.enum([
  "pending",
  "in_progress",
  "resolved",
  "closed",
]);

export const createComplaintSchema = z
  .object({
    body: z
      .object({
        phone: z
          .string()
          .regex(/^01[0125][0-9]{8}$/, "Invalid Egyptian phone number"),

        title: z.string().trim().min(8).max(50),

        description: z.string().trim().min(1).max(500),

        booking: z
          .string()
          .refine(
            (value) => mongoose.Types.ObjectId.isValid(value),
            "Invalid booking ID",
          )
          .optional(),
      })
      .strict(),

    params: z.object({}).strict(),
    query: z.object({}).strict(),
  })
  .strict();

export const complaintIdParamSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
});

export const listComplaintsQuerySchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
      status: complaintStatusEnum.optional(),
    })
    .strict(),
});

export const updateComplaintSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  body: z
    .object({
      status: complaintStatusEnum.optional(),
      adminNotes: z.string().trim().max(1000).optional(),
    })
    .strict()
    .refine(
      (data) => data.status !== undefined || data.adminNotes !== undefined,
      {
        message: "At least one of status or adminNotes must be provided",
      },
    ),
});
