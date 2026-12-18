import { Router } from "express";

import authenticate from "../../middlewares/authenticate.js";
import authorize from "../../middlewares/authorize.js";
import validate from "../../middlewares/validate.js";
import {
  createReviewController,
  deleteReviewController,
  getAdminReviewsController,
  getMyReviewsController,
  getPublicSpaceReviewsController,
  updateReviewVisibilityController,
} from "./reviews.controllers.js";
import {
  adminReviewsQuerySchema,
  createReviewSchema,
  paginationQuerySchema,
  reviewIdParamSchema,
  spaceReviewsQuerySchema,
  updateReviewVisibilitySchema,
} from "./reviews.validation.js";

const router = Router();

// Public: visible reviews for a published space
router.get(
  "/spaces/:spaceId",
  validate(spaceReviewsQuerySchema),
  getPublicSpaceReviewsController,
);

router.use(authenticate);

// Client routes
router.post(
  "/",
  authorize("client"),
  validate(createReviewSchema),
  createReviewController,
);
router.get(
  "/my-reviews",
  authorize("client"),
  validate(paginationQuerySchema),
  getMyReviewsController,
);

// Admin routes
router.get(
  "/",
  authorize("admin"),
  validate(adminReviewsQuerySchema),
  getAdminReviewsController,
);
router.patch(
  "/:reviewId/visibility",
  authorize("admin"),
  validate(updateReviewVisibilitySchema),
  updateReviewVisibilityController,
);
router.delete(
  "/:reviewId",
  authorize("admin"),
  validate(reviewIdParamSchema),
  deleteReviewController,
);

export default router;

