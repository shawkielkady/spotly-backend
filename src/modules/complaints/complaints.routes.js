import { Router } from "express";

import authenticate from "../../middlewares/authenticate.js";
import authorize from "../../middlewares/authorize.js";
import validate from "../../middlewares/validate.js";
import {
  createComplaintController,
  getComplaintByIdController,
  getComplaintsController,
  updateComplaintController,
} from "./complaints.controllers.js";
import {
  complaintIdParamSchema,
  createComplaintSchema,
  listComplaintsQuerySchema,
  updateComplaintSchema,
} from "./ComplaintValidation.js";

const router = Router();

router.use(authenticate);

router.post(
  "/",
  authorize("client"),
  validate(createComplaintSchema),
  createComplaintController,
);
router.get(
  "/",
  authorize("client", "admin"),
  validate(listComplaintsQuerySchema),
  getComplaintsController,
);
router.get(
  "/:id",
  authorize("client", "admin"),
  validate(complaintIdParamSchema),
  getComplaintByIdController,
);
router.patch(
  "/:id",
  authorize("admin"),
  validate(updateComplaintSchema),
  updateComplaintController,
);

export default router;

