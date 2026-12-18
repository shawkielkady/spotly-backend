import mongoose from "mongoose";

const receiptSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
    },

    publicId: {
      type: String,
      default: null,
    },

    originalName: {
      type: String,
      default: null,
    },
  },
  { _id: false },
);

const paymentSchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
      unique: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    currency: {
      type: String,
      default: "EGP",
    },

    method: {
      type: String,
      enum: ["instapay"],
      default: "instapay",
    },

    senderName: {
      type: String,
      trim: true,
      default: null,
    },

    senderPhone: {
      type: String,
      trim: true,
      default: null,
    },

    receipt: {
      type: receiptSchema,
      required: true,
    },

    status: {
      type: String,
      enum: ["pending_verification", "verified", "rejected"],
      default: "pending_verification",
    },

    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    verifiedAt: {
      type: Date,
      default: null,
    },

    rejectionReason: {
      type: String,
      trim: true,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

paymentSchema.index({ status: 1, createdAt: -1 });

const Payment = mongoose.model("Payment", paymentSchema);

export default Payment;
