import mongoose from "mongoose";

import Review from "./reviewModel.js";
import Booking from "../bookings/bookingModel.js";
import Payment from "../payements/payementModel.js";
import Space from "../spaces/spaceModel.js";
import ApiError from "../../utils/ApiError.js";
import { getPagination, getPaginationMeta } from "../../utils/pagination.js";

export const recalculateSpaceRating = async (spaceId, session = null) => {
  const stats = await Review.aggregate([
    {
      $match: {
        space: new mongoose.Types.ObjectId(spaceId),
        isVisible: true,
      },
    },
    {
      $group: {
        _id: null,
        avgRating: { $avg: "$rating" },
        count: { $sum: 1 },
      },
    },
  ]).session(session);

  const reviewsCount = stats[0]?.count ?? 0;
  const ratingAverage =
    reviewsCount > 0 ? Math.round(stats[0].avgRating * 100) / 100 : 0;

  await Space.updateOne(
    { _id: spaceId },
    { $set: { ratingAverage, reviewsCount } },
    { session },
  );

  return { ratingAverage, reviewsCount };
};

export const createReview = async (userId, { booking_id, rating, comment }) => {
  const session = await mongoose.startSession();
  let createdReview;

  try {
    await session.withTransaction(async () => {
      const booking = await Booking.findById(booking_id).session(session);

      if (!booking) {
        throw new ApiError(404, "Booking not found");
      }

      if (booking.client.toString() !== userId.toString()) {
        throw new ApiError(403, "You are not allowed to review this booking");
      }

      if (booking.status !== "completed") {
        throw new ApiError(400, "Only completed bookings can be reviewed");
      }

      if (!booking.payment) {
        throw new ApiError(
          400,
          "Only bookings with a verified payment can be reviewed",
        );
      }

      const payment = await Payment.findById(booking.payment).session(session);
      if (!payment || payment.status !== "verified") {
        throw new ApiError(
          400,
          "Only bookings with a verified payment can be reviewed",
        );
      }

      const existing = await Review.findOne({ booking: booking._id }).session(
        session,
      );
      if (existing) {
        throw new ApiError(409, "Review already exists for this booking");
      }

      // Lock Space document inside transaction to serialize rating recalculation
      await Space.findOneAndUpdate(
        { _id: booking.space },
        { $inc: { __v: 1 } },
        { session },
      );

      try {
        const [review] = await Review.create(
          [
            {
              booking: booking._id,
              user: userId,
              space: booking.space,
              rating,
              comment: comment ?? "",
              isVisible: true,
            },
          ],
          { session },
        );
        createdReview = review;
      } catch (error) {
        if (error.code === 11000) {
          throw new ApiError(409, "Review already exists for this booking");
        }
        throw error;
      }

      await recalculateSpaceRating(booking.space, session);
    });
  } finally {
    await session.endSession();
  }

  return createdReview;
};

export const getMyReviews = async (userId, query = {}) => {
  const { page, limit, skip } = getPagination(query);
  const filter = { user: userId };

  const [reviews, total] = await Promise.all([
    Review.find(filter)
      .populate("space", "title images")
      .populate("booking", "bookingCode startDate endDate")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Review.countDocuments(filter),
  ]);

  return {
    reviews,
    pagination: getPaginationMeta(total, page, limit),
  };
};

export const getPublicSpaceReviews = async (spaceId, query = {}) => {
  const space = await Space.findOne({ _id: spaceId, status: "published" });

  if (!space) {
    throw new ApiError(404, "Space not found");
  }

  const { page, limit, skip } = getPagination(query);
  const filter = { space: spaceId, isVisible: true };

  const [reviews, total] = await Promise.all([
    Review.find(filter)
      .populate("user", "fullName avatar")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Review.countDocuments(filter),
  ]);

  return {
    reviews,
    pagination: getPaginationMeta(total, page, limit),
  };
};

export const getAdminReviews = async (query = {}) => {
  const { page, limit, skip } = getPagination(query);
  const filter = {};

  if (query.is_visible !== undefined) {
    filter.isVisible = query.is_visible === "true";
  }

  if (query.rating !== undefined) {
    filter.rating = query.rating;
  }

  if (query.space_id !== undefined) {
    filter.space = query.space_id;
  }

  const [reviews, total] = await Promise.all([
    Review.find(filter)
      .populate("user", "fullName email")
      .populate("space", "title")
      .populate("booking", "bookingCode")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Review.countDocuments(filter),
  ]);

  return {
    reviews,
    pagination: getPaginationMeta(total, page, limit),
  };
};

export const updateReviewVisibility = async (reviewId, isVisible) => {
  const session = await mongoose.startSession();
  let updatedReview;

  try {
    await session.withTransaction(async () => {
      const review = await Review.findById(reviewId).session(session);

      if (!review) {
        throw new ApiError(404, "Review not found");
      }

      await Space.findOneAndUpdate(
        { _id: review.space },
        { $inc: { __v: 1 } },
        { session },
      );

      updatedReview = await Review.findByIdAndUpdate(
        reviewId,
        { isVisible },
        { session, returnDocument: "after" },
      );

      await recalculateSpaceRating(review.space, session);
    });
  } finally {
    await session.endSession();
  }

  return updatedReview;
};

export const deleteReview = async (reviewId) => {
  const session = await mongoose.startSession();
  let deletedReview;

  try {
    await session.withTransaction(async () => {
      const review = await Review.findById(reviewId).session(session);

      if (!review) {
        throw new ApiError(404, "Review not found");
      }

      await Space.findOneAndUpdate(
        { _id: review.space },
        { $inc: { __v: 1 } },
        { session },
      );

      deletedReview = await Review.findByIdAndDelete(reviewId).session(
        session,
      );

      await recalculateSpaceRating(review.space, session);
    });
  } finally {
    await session.endSession();
  }

  return deletedReview;
};

