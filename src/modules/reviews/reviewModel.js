import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
      unique: true,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    space: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Space",
      required: true,
    },

    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: {
        validator: Number.isInteger,
        message: "Rating must be an integer between 1 and 5",
      },
    },

    comment: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },

    isVisible: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  },
);

// One review per booking
reviewSchema.index({ booking: 1 }, { unique: true });

// Retrieve visible reviews for a space
reviewSchema.index({ space: 1, isVisible: 1, createdAt: -1 });

// Calculate average rating and review count efficiently
reviewSchema.index({ space: 1, isVisible: 1, rating: 1 });

const Review = mongoose.model("Review", reviewSchema);

export default Review;
