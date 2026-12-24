import mongoose from "mongoose";

const ComplainSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      default: null,
    },

    status: {
      type: String,
      enum: ["pending", "in_progress", "resolved", "closed"],
      default: "pending",
    },

    adminNotes: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { timestamps: true },
);

ComplainSchema.index({ user: 1, createdAt: -1 });
ComplainSchema.index({ status: 1, createdAt: -1 });

const Complaint = mongoose.model("Complaint", ComplainSchema);

export default Complaint;
