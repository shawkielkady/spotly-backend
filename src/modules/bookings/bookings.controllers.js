import asyncHandler from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/ApiResponse.js";

import {
  createBooking,
  getBookings,
  getBookingById,
  approveBooking,
  rejectBooking,
  cancelBooking,
  completeBooking,
} from "./bookings.service.js";

export const createBookingController = asyncHandler(async (req, res) => {
  const booking = await createBooking(req.user._id, req.validated.body);

  res
    .status(201)
    .json(new ApiResponse(201, "Booking created successfully", booking));
});

export const getBookingsController = asyncHandler(async (req, res) => {
  const result = await getBookings(req.user, req.validated.query);

  res
    .status(200)
    .json(new ApiResponse(200, "Bookings retrieved successfully", result));
});

export const getBookingByIdController = asyncHandler(async (req, res) => {
  const booking = await getBookingById(req.validated.params.id, req.user);

  res
    .status(200)
    .json(new ApiResponse(200, "Booking retrieved successfully", booking));
});

export const approveBookingController = asyncHandler(async (req, res) => {
  const booking = await approveBooking(req.validated.params.id);

  res
    .status(200)
    .json(new ApiResponse(200, "Booking approved successfully", booking));
});

export const rejectBookingController = asyncHandler(async (req, res) => {
  const booking = await rejectBooking(
    req.validated.params.id,
    req.validated.body.rejection_reason,
  );

  res
    .status(200)
    .json(new ApiResponse(200, "Booking rejected successfully", booking));
});

export const cancelBookingController = asyncHandler(async (req, res) => {
  const booking = await cancelBooking(req.validated.params.id, req.user._id);

  res
    .status(200)
    .json(new ApiResponse(200, "Booking cancelled successfully", booking));
});

export const completeBookingController = asyncHandler(async (req, res) => {
  const booking = await completeBooking(req.validated.params.id);

  res
    .status(200)
    .json(new ApiResponse(200, "Booking completed successfully", booking));
});
