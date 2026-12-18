import { Router } from "express";

import authenticate from "../../middlewares/authenticate.js";
import authorize from "../../middlewares/authorize.js";
import validate from "../../middlewares/validate.js";
import upload from "../../middlewares/uploads.js";

import {
  submitPaymentSchema,
  rejectPaymentSchema,
  paymentIdParamSchema,
} from "./payments.validation.js";

import { paginationQuerySchema } from "../../utils/common-validation.js";

import {
  submitPaymentController,
  getPaymentsController,
  getPaymentByIdController,
  verifyPaymentController,
  rejectPaymentController,
} from "./payments.controllers.js";

const router = Router();

router.use(authenticate);

// Client: submit payment receipt
router.post(
  "/bookings/:bookingId/receipt",
  authorize("client"),
  upload.single("receipt"),
  validate(submitPaymentSchema),
  submitPaymentController,
);

// Client/Admin: list payments
router.get("/", validate(paginationQuerySchema), getPaymentsController);

// Client/Admin: get payment details
router.get(
  "/:paymentId",
  validate(paymentIdParamSchema),
  getPaymentByIdController,
);

// Admin: verify payment
router.patch(
  "/:paymentId/verify",
  authorize("admin"),
  validate(paymentIdParamSchema),
  verifyPaymentController,
);

// Admin: reject payment
router.patch(
  "/:paymentId/reject",
  authorize("admin"),
  validate(rejectPaymentSchema),
  rejectPaymentController,
);

export default router;
