import asyncHandler from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/ApiResponse.js";
import {
  createReview,
  deleteReview,
  getAdminReviews,
  getMyReviews,
  getPublicSpaceReviews,
  updateReviewVisibility,
} from "./reviews.service.js";

export const createReviewController = asyncHandler(async (req, res) => {
  const review = await createReview(req.user._id, req.validated.body);

  res
    .status(201)
    .json(new ApiResponse(201, "Review created successfully", { review }));
});

export const getMyReviewsController = asyncHandler(async (req, res) => {
  const result = await getMyReviews(req.user._id, req.validated.query);

  res
    .status(200)
    .json(new ApiResponse(200, "Reviews retrieved successfully", result));
});

export const getPublicSpaceReviewsController = asyncHandler(
  async (req, res) => {
    const result = await getPublicSpaceReviews(
      req.validated.params.spaceId,
      req.validated.query,
    );

    res
      .status(200)
      .json(new ApiResponse(200, "Reviews retrieved successfully", result));
  },
);

export const getAdminReviewsController = asyncHandler(async (req, res) => {
  const result = await getAdminReviews(req.validated.query);

  res
    .status(200)
    .json(new ApiResponse(200, "Reviews retrieved successfully", result));
});

export const updateReviewVisibilityController = asyncHandler(
  async (req, res) => {
    const review = await updateReviewVisibility(
      req.validated.params.reviewId,
      req.validated.body.is_visible,
    );

    res
      .status(200)
      .json(
        new ApiResponse(200, "Review visibility updated successfully", {
          review,
        }),
      );
  },
);

export const deleteReviewController = asyncHandler(async (req, res) => {
  await deleteReview(req.validated.params.reviewId);

  res
    .status(200)
    .json(new ApiResponse(200, "Review deleted successfully"));
});

