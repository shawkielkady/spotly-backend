import { z } from "zod";
import {
  objectIdSchema,
  paginationQuerySchema,
} from "../../utils/common-validation.js";

export { paginationQuerySchema };

export const spaceIdParamSchema = z.object({
  params: z.object({
    spaceId: objectIdSchema,
  }),
});

