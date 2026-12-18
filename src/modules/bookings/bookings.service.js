import { randomBytes } from "crypto";
import Booking from "./bookingModel.js";
import Space from "../spaces/spaceModel.js";
import ApiError from "../../utils/ApiError.js";
import mongoose from "mongoose";
import { getPagination, getPaginationMeta } from "../../utils/pagination.js";
import {
  DEFAULT_SETTINGS,
  getOrCreateSettings,
} from "../settings/settings.service.js";

const DAY_IN_MS = 24 * 60 * 60 * 1000;

const roundMoney = (amount) =>
  Math.round((amount + Number.EPSILON) * 100) / 100;

const normalizeDate = (date) =>
  new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );

const generateBookingCode = () =>
  `SPT-${randomBytes(5).toString("hex").toUpperCase()}`;

const calculatePricing = (dailyPrice, days, settings = DEFAULT_SETTINGS) => {
  const subtotal = roundMoney(dailyPrice * days);

  const serviceFee =
    settings.serviceFeeType === "percentage"
      ? roundMoney((subtotal * settings.serviceFeeValue) / 100)
      : roundMoney(settings.serviceFeeValue);

  const taxableAmount = subtotal + serviceFee;

  const vatAmount = roundMoney(
    (taxableAmount * settings.vatPercentage) / 100,
  );

  return {
    dailyPrice,
    subtotal,
    serviceFee,
    vatPercentage: settings.vatPercentage,
    vatAmount,
    total: roundMoney(taxableAmount + vatAmount),
    currency: settings.currency,
  };
};

const checkBookingConflict = async (
  { spaceId, startDate, endDate },
  session = null,
) => {
  return Booking.findOne({
    space: spaceId,
    status: "approved",
    startDate: { $lt: endDate },
    endDate: { $gt: startDate },
  }).session(session);
};

export const createBooking = async (clientId, bookingData) => {
  const { space_id, start_date, end_date } = bookingData;

  const space = await Space.findById(space_id);

  if (!space) {
    throw new ApiError(404, "Space not found");
  }

  if (space.status !== "published") {
    throw new ApiError(400, "This space is not available for booking");
  }

  const startDate = normalizeDate(start_date);
  const endDate = normalizeDate(end_date);
  const today = normalizeDate(new Date());

  if (startDate < today) {
    throw new ApiError(400, "Booking start date cannot be in the past");
  }

  const days = (endDate.getTime() - startDate.getTime()) / DAY_IN_MS;

  if (!Number.isInteger(days) || days < 1) {
    throw new ApiError(400, "Invalid booking date range");
  }

  if (days < space.minBookingDays) {
    throw new ApiError(
      400,
      `Minimum booking duration is ${space.minBookingDays} days`,
    );
  }

  const conflict = await checkBookingConflict({
    spaceId: space._id,
    startDate,
    endDate,
  });

  if (conflict) {
    throw new ApiError(
      409,
      "This space is already booked for the selected dates",
    );
  }

  let settings;
  try {
    settings = await getOrCreateSettings();
  } catch (error) {
    console.error(
      "Failed to load platform settings, using fallback defaults:",
      error,
    );
    settings = DEFAULT_SETTINGS;
  }

  const pricing = calculatePricing(space.pricePerDay, days, settings);

  const booking = await Booking.create({
    bookingCode: generateBookingCode(),
    client: clientId,
    space: space._id,
    startDate,
    endDate,
    days,
    pricing,
    status: "pending",
  });

  return booking;
};

// List bookings
export const getBookings = async (user, query) => {
  const { page = 1, limit = 10 } = query;
  const { skip } = getPagination({ page, limit });

  const filter = {};

  if (user.role === "client") {
    filter.client = user._id;
  }

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .populate("space", "title images pricePerDay")
      .populate("client", "fullName email phone")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    Booking.countDocuments(filter),
  ]);

  return {
    bookings,
    pagination: getPaginationMeta(total, page, limit),
  };
};

// Get booking details
export const getBookingById = async (bookingId, user) => {
  if (!mongoose.isValidObjectId(bookingId)) {
    throw new ApiError(400, "Invalid booking ID");
  }

  const booking = await Booking.findById(bookingId)
    .populate("space")
    .populate("client", "fullName email phone");

  if (!booking) {
    throw new ApiError(404, "Booking not found");
  }

  if (
    user.role === "client" &&
    booking.client._id.toString() !== user._id.toString()
  ) {
    throw new ApiError(403, "You are not allowed to access this booking");
  }

  return booking;
};

// Approve booking
export const approveBooking = async (bookingId) => {
  const session = await mongoose.startSession();
  let approvedBooking;

  try {
    await session.withTransaction(async () => {
      const booking = await Booking.findById(bookingId).session(session);

      if (!booking) {
        throw new ApiError(404, "Booking not found");
      }

      if (booking.status !== "pending") {
        throw new ApiError(400, "Only pending bookings can be approved");
      }

      // Acquire a document-level write lock on the space inside the transaction
      // so concurrent approvals for overlapping dates serialize safely.
      const space = await Space.findOneAndUpdate(
        { _id: booking.space },
        { $inc: { __v: 1 } },
        { session, returnDocument: "after" },
      );

      if (!space || space.status !== "published") {
        throw new ApiError(400, "This space is no longer available");
      }

      const conflict = await checkBookingConflict(
        {
          spaceId: booking.space,
          startDate: booking.startDate,
          endDate: booking.endDate,
        },
        session,
      );

      if (conflict) {
        throw new ApiError(
          409,
          "Another approved booking conflicts with these dates",
        );
      }

      approvedBooking = await Booking.findOneAndUpdate(
        { _id: bookingId, status: "pending" },
        { status: "approved", approvedAt: new Date() },
        { session, returnDocument: "after" },
      );

      if (!approvedBooking) {
        throw new ApiError(400, "Only pending bookings can be approved");
      }
    });
  } finally {
    await session.endSession();
  }

  return approvedBooking;
};

// Reject booking
export const rejectBooking = async (bookingId, rejectionReason) => {
  const booking = await Booking.findById(bookingId);

  if (!booking) {
    throw new ApiError(404, "Booking not found");
  }

  if (booking.status !== "pending") {
    throw new ApiError(400, "Only pending bookings can be rejected");
  }

  booking.status = "rejected";
  booking.rejectionReason = rejectionReason;
  booking.rejectedAt = new Date();

  await booking.save();

  return booking;
};

// Cancel booking
export const cancelBooking = async (bookingId, clientId) => {
  const booking = await Booking.findById(bookingId);

  if (!booking) {
    throw new ApiError(404, "Booking not found");
  }

  if (booking.client.toString() !== clientId.toString()) {
    throw new ApiError(403, "You are not allowed to cancel this booking");
  }

  if (!["pending", "approved"].includes(booking.status)) {
    throw new ApiError(400, "This booking cannot be cancelled");
  }

  booking.status = "cancelled";
  booking.cancelledAt = new Date();

  await booking.save();

  return booking;
};

// Complete booking
export const completeBooking = async (bookingId) => {
  const booking = await Booking.findById(bookingId);

  if (!booking) {
    throw new ApiError(404, "Booking not found");
  }

  if (booking.status !== "approved") {
    throw new ApiError(400, "Only approved bookings can be completed");
  }

  if (new Date() < booking.endDate) {
    throw new ApiError(400, "Booking cannot be completed before its end date");
  }

  booking.status = "completed";
  booking.completedAt = new Date();

  await booking.save();

  return booking;
};
