import { z } from "zod";

export const updateSettingsSchema = z.object({
  body: z
    .object({
      service_fee_type: z.enum(["fixed", "percentage"]).optional(),
      service_fee_value: z.number().min(0).optional(),
      vat_percentage: z.number().min(0).max(100).optional(),
      currency: z.string().trim().min(1).max(10).optional(),
      instapay_receiver_name: z.string().trim().max(100).optional(),
      instapay_receiver_phone: z
        .string()
        .trim()
        .min(10, "Phone number must be at least 10 characters")
        .max(20, "Phone number must be at most 20 characters")
        .regex(/^[0-9+\-\s()]+$/, "Invalid InstaPay receiver phone format")
        .optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one setting field must be provided",
    }),
});

