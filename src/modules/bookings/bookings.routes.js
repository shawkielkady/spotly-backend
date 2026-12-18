import { Router } from "express";

import authenticate from "../../middlewares/authenticate.js";
import authorize from "../../middlewares/authorize.js";
import validate from "../../middlewares/validate.js";

import {
  createBookingSchema,
  bookingIdParamSchema,
  bookingListQuerySchema,
  rejectBookingSchema,
} from "./bookings.validation.js";

import {
  createBookingController,
  getBookingsController,
  getBookingByIdController,
  approveBookingController,
  rejectBookingController,
  cancelBookingController,
  completeBookingController,
} from "./bookings.controllers.js";

const router = Router();

// All booking routes require authentication
router.use(authenticate);

// Create booking - Client
router.post(
  "/",
  authorize("client"),
  validate(createBookingSchema),
  createBookingController,
);

// List bookings - Client and Admin
router.get("/", validate(bookingListQuerySchema), getBookingsController);

// Booking details - Client and Admin
router.get("/:id", validate(bookingIdParamSchema), getBookingByIdController);

// Approve booking - Admin
router.patch(
  "/:id/approve",
  authorize("admin"),
  validate(bookingIdParamSchema),
  approveBookingController,
);

// Reject booking - Admin
router.patch(
  "/:id/reject",
  authorize("admin"),
  validate(rejectBookingSchema),
  rejectBookingController,
);

// Cancel booking - Client
router.patch(
  "/:id/cancel",
  authorize("client"),
  validate(bookingIdParamSchema),
  cancelBookingController,
);

// Complete booking - Admin
router.patch(
  "/:id/complete",
  authorize("admin"),
  validate(bookingIdParamSchema),
  completeBookingController,
);

export default router;
