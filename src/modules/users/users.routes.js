import { Router } from "express";

import authenticate from "../../middlewares/authenticate.js";
import authorize from "../../middlewares/authorize.js";
import validate from "../../middlewares/validate.js";
import {
  activateUser,
  changePassword,
  deactivateUser,
  getMe,
  getUserDetails,
  listUsers,
  updateMe,
} from "./users.controllers.js";
import {
  changePasswordSchema,
  getUsersQuerySchema,
  updateProfileSchema,
  userIdParamSchema,
} from "./users.validation.js";

const router = Router();

router.use(authenticate);

// Current user routes
router.get("/me", getMe);
router.patch("/me", validate(updateProfileSchema), updateMe);
router.patch("/me/password", validate(changePasswordSchema), changePassword);

// Admin routes
router.get("/", authorize("admin"), validate(getUsersQuerySchema), listUsers);
router.get(
  "/:id",
  authorize("admin"),
  validate(userIdParamSchema),
  getUserDetails,
);
router.patch(
  "/:id/activate",
  authorize("admin"),
  validate(userIdParamSchema),
  activateUser,
);
router.patch(
  "/:id/deactivate",
  authorize("admin"),
  validate(userIdParamSchema),
  deactivateUser,
);

export default router;

