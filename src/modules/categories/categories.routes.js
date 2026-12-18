import { Router } from "express";

import authenticate from "../../middlewares/authenticate.js";
import authorize from "../../middlewares/authorize.js";
import validate from "../../middlewares/validate.js";
import {
  activateCategory,
  addCategory,
  deactivateCategory,
  editCategory,
  getCategoryDetails,
  listCategories,
} from "./categories.controllers.js";
import {
  createCategorySchema,
  idParamSchema,
  paginationQuerySchema,
  updateCategorySchema,
} from "./categories.validation.js";

const router = Router();

// Public routes
router.get("/", validate(paginationQuerySchema), listCategories);
router.get("/:id", validate(idParamSchema), getCategoryDetails);

// Admin routes
router.use(authenticate, authorize("admin"));
router.post("/", validate(createCategorySchema), addCategory);
router.patch("/:id", validate(updateCategorySchema), editCategory);
router.patch("/:id/activate", validate(idParamSchema), activateCategory);
router.patch("/:id/deactivate", validate(idParamSchema), deactivateCategory);

export default router;

