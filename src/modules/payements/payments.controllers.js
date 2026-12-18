import asyncHandler from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/ApiResponse.js";

import {
  submitPayment,
  getPayments,
  getPaymentById,
  verifyPayment,
  rejectPayment,
} from "./payments.service.js";

// Submit payment receipt
export const submitPaymentController = asyncHandler(async (req, res) => {
  const payment = await submitPayment(
    req.validated.params.bookingId,
    req.user._id,
    req.file,
    req.validated.body,
  );

  res
    .status(201)
    .json(
      new ApiResponse(201, "Payment receipt submitted successfully", payment),
    );
});

// Get payments list
export const getPaymentsController = asyncHandler(async (req, res) => {
  const result = await getPayments(req.user, req.validated.query);

  res
    .status(200)
    .json(new ApiResponse(200, "Payments retrieved successfully", result));
});

// Get payment details
export const getPaymentByIdController = asyncHandler(async (req, res) => {
  const payment = await getPaymentById(
    req.validated.params.paymentId,
    req.user,
  );

  res
    .status(200)
    .json(new ApiResponse(200, "Payment retrieved successfully", payment));
});

// Verify payment
export const verifyPaymentController = asyncHandler(async (req, res) => {
  const payment = await verifyPayment(
    req.validated.params.paymentId,
    req.user._id,
  );

  res
    .status(200)
    .json(new ApiResponse(200, "Payment verified successfully", payment));
});

// Reject payment
export const rejectPaymentController = asyncHandler(async (req, res) => {
  const payment = await rejectPayment(
    req.validated.params.paymentId,
    req.validated.body.rejection_reason,
  );

  res
    .status(200)
    .json(new ApiResponse(200, "Payment rejected successfully", payment));
});
