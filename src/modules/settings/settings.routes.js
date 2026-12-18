import { Router } from "express";

import authenticate from "../../middlewares/authenticate.js";
import authorize from "../../middlewares/authorize.js";
import validate from "../../middlewares/validate.js";
import {
  getAdminSettingsController,
  getPublicSettingsController,
  updateSettingsController,
} from "./settings.controllers.js";
import { updateSettingsSchema } from "./settings.validation.js";

const router = Router();

// Public settings
router.get("/", getPublicSettingsController);

// Admin settings
router.get(
  "/admin",
  authenticate,
  authorize("admin"),
  getAdminSettingsController,
);
router.patch(
  "/",
  authenticate,
  authorize("admin"),
  validate(updateSettingsSchema),
  updateSettingsController,
);

export default router;

