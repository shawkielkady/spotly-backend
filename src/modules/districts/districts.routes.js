import { Router } from "express";

import authenticate from "../../middlewares/authenticate.js";
import authorize from "../../middlewares/authorize.js";
import validate from "../../middlewares/validate.js";
import {
  activateDistrict,
  addDistrict,
  deactivateDistrict,
  editDistrict,
  getDistrictDetails,
  listDistricts,
} from "./districts.controllers.js";
import {
  createDistrictSchema,
  getDistrictsQuerySchema,
  idParamSchema,
  updateDistrictSchema,
} from "./districts.validation.js";

const router = Router();

// Public routes
router.get("/", validate(getDistrictsQuerySchema), listDistricts);
router.get("/:id", validate(idParamSchema), getDistrictDetails);

// Admin routes
router.use(authenticate, authorize("admin"));
router.post("/", validate(createDistrictSchema), addDistrict);
router.patch("/:id", validate(updateDistrictSchema), editDistrict);
router.patch("/:id/activate", validate(idParamSchema), activateDistrict);
router.patch("/:id/deactivate", validate(idParamSchema), deactivateDistrict);

export default router;

