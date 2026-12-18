import Payment from "./payementModel.js";
import Booking from "../bookings/bookingModel.js";

import ApiError from "../../utils/ApiError.js";
import { getPagination, getPaginationMeta } from "../../utils/pagination.js";

import uploadToCloudinary from "../../utils/uploadToCloudinary.js";
import deleteFromCloudinary from "../../utils/deleteFromCloudinary.js";

// Submit payment receipt
export const submitPayment = async (bookingId, clientId, file, paymentData) => {
  if (!file) {
    throw new ApiError(400, "Payment receipt is required");
  }

  const booking = await Booking.findById(bookingId);

  if (!booking) {
    throw new ApiError(404, "Booking not found");
  }

  if (booking.client.toString() !== clientId.toString()) {
    throw new ApiError(
      403,
      "You are not allowed to submit payment for this booking",
    );
  }

  if (booking.status !== "approved") {
    throw new ApiError(
      400,
      "Payment can only be submitted for approved bookings",
    );
  }

  const existingPayment = await Payment.findOne({
    booking: booking._id,
  });

  if (existingPayment?.status === "verified") {
    throw new ApiError(400, "Payment has already been verified");
  }

  if (existingPayment?.status === "pending_verification") {
    throw new ApiError(400, "Payment is already waiting for verification");
  }

  const uploadedReceipt = await uploadToCloudinary(
    file.buffer,
    "spotly/payments",
  );

  try {
    let payment;

    if (existingPayment) {
      const oldPublicId = existingPayment.receipt?.publicId;

      existingPayment.amount = booking.pricing.total;
      existingPayment.currency = booking.pricing.currency;
      existingPayment.senderName = paymentData.sender_name || null;
      existingPayment.senderPhone = paymentData.sender_phone || null;

      existingPayment.receipt = {
        url: uploadedReceipt.url,
        publicId: uploadedReceipt.publicId,
        originalName: file.originalname,
      };

      existingPayment.status = "pending_verification";
      existingPayment.rejectionReason = null;
      existingPayment.verifiedBy = null;
      existingPayment.verifiedAt = null;

      payment = await existingPayment.save();

      if (oldPublicId) {
        try {
          await deleteFromCloudinary(oldPublicId);
        } catch (error) {
          console.error("Failed to delete old payment receipt:", error);
        }
      }
    } else {
      payment = await Payment.create({
        booking: booking._id,
        amount: booking.pricing.total,
        currency: booking.pricing.currency,
        method: "instapay",
        senderName: paymentData.sender_name || null,
        senderPhone: paymentData.sender_phone || null,
        receipt: {
          url: uploadedReceipt.url,
          publicId: uploadedReceipt.publicId,
          originalName: file.originalname,
        },
        status: "pending_verification",
      });

      booking.payment = payment._id;
      await booking.save();
    }

    return payment;
  } catch (error) {
    try {
      await deleteFromCloudinary(uploadedReceipt.publicId);
    } catch (cleanupError) {
      console.error("Failed to clean up uploaded receipt:", cleanupError);
    }

    throw error;
  }
};

// Get payments
export const getPayments = async (user, query) => {
  const { page, limit, skip } = getPagination(query);

  const filter = {};

  if (user.role === "client") {
    const clientBookings = await Booking.find({
      client: user._id,
    }).select("_id");

    filter.booking = {
      $in: clientBookings.map((booking) => booking._id),
    };
  }

  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .populate({
        path: "booking",
        populate: {
          path: "space",
          select: "title images",
        },
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    Payment.countDocuments(filter),
  ]);

  return {
    payments,
    pagination: getPaginationMeta(total, page, limit),
  };
};

// Get payment details
export const getPaymentById = async (paymentId, user) => {
  const payment = await Payment.findById(paymentId).populate({
    path: "booking",
    populate: {
      path: "space",
      select: "title images",
    },
  });

  if (!payment) {
    throw new ApiError(404, "Payment not found");
  }

  if (
    user.role === "client" &&
    payment.booking.client?.toString() !== user._id.toString()
  ) {
    throw new ApiError(403, "You are not allowed to access this payment");
  }

  return payment;
};

// Verify payment
export const verifyPayment = async (paymentId, adminId) => {
  const existing = await Payment.findById(paymentId);

  if (!existing) {
    throw new ApiError(404, "Payment not found");
  }

  if (existing.status !== "pending_verification") {
    throw new ApiError(400, "Only pending payments can be verified");
  }

  const payment = await Payment.findOneAndUpdate(
    { _id: paymentId, status: "pending_verification" },
    {
      status: "verified",
      verifiedBy: adminId,
      verifiedAt: new Date(),
      rejectionReason: null,
    },
    { returnDocument: "after" },
  );

  if (!payment) {
    throw new ApiError(400, "Only pending payments can be verified");
  }

  return payment;
};

// Reject payment
export const rejectPayment = async (paymentId, rejectionReason) => {
  const existing = await Payment.findById(paymentId);

  if (!existing) {
    throw new ApiError(404, "Payment not found");
  }

  if (existing.status !== "pending_verification") {
    throw new ApiError(400, "Only pending payments can be rejected");
  }

  const payment = await Payment.findOneAndUpdate(
    { _id: paymentId, status: "pending_verification" },
    {
      status: "rejected",
      rejectionReason,
      verifiedBy: null,
      verifiedAt: null,
    },
    { returnDocument: "after" },
  );

  if (!payment) {
    throw new ApiError(400, "Only pending payments can be rejected");
  }

  return payment;
};
