import { Router } from "express";
import jwt from "jsonwebtoken";

import authenticate from "../../middlewares/authenticate.js";
import authorize from "../../middlewares/authorize.js";
import validate from "../../middlewares/validate.js";
import upload from "../../middlewares/uploads.js";
import User from "../users/userModel.js";
import { env } from "../../config/env.js";

import {
  createSpaceSchema,
  getPublicSpacesSchema,
  idParamSchema,
  paginationQuerySchema,
  updateSpaceFeaturedSchema,
  updateSpaceSchema,
  updateSpaceStatusSchema,
} from "./spaces.validation.js";
import {
  createSpaceController,
  getFeaturedSpacesController,
  getPublicSpacesController,
  getSpaceDetailsController,
  updateSpaceController,
  updateSpaceFeaturedController,
  updateSpaceStatusController,
} from "./spaces.controllers.js";

const optionalAuthenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next();
  }

  const token = authHeader.split(" ")[1];
  if (!token) {
    return next();
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (user && user.isActive) {
      req.user = user;
    }
  } catch {
    // Public endpoint: ignore invalid/expired optional token
  }

  return next();
};

const router = Router();

router.get("/", validate(getPublicSpacesSchema), getPublicSpacesController);
router.get(
  "/featured",
  validate(paginationQuerySchema),
  getFeaturedSpacesController,
);
router.get(
  "/:id",
  optionalAuthenticate,
  validate(idParamSchema),
  getSpaceDetailsController,
);

router.post(
  "/",
  authenticate,
  authorize("admin"),
  upload.array("images", 10),
  validate(createSpaceSchema),
  createSpaceController,
);
router.patch(
  "/:id",
  authenticate,
  authorize("admin"),
  upload.array("images", 10),
  validate(updateSpaceSchema),
  updateSpaceController,
);
router.patch(
  "/:id/status",
  authenticate,
  authorize("admin"),
  validate(updateSpaceStatusSchema),
  updateSpaceStatusController,
);
router.patch(
  "/:id/featured",
  authenticate,
  authorize("admin"),
  validate(updateSpaceFeaturedSchema),
  updateSpaceFeaturedController,
);
export default router;
