import { Router } from "express";

import authenticate from "../../middlewares/authenticate.js";
import authorize from "../../middlewares/authorize.js";
import validate from "../../middlewares/validate.js";
import {
  activateCity,
  addCity,
  deactivateCity,
  editCity,
  getCityDetails,
  listCities,
} from "./cities.controllers.js";
import {
  createCitySchema,
  idParamSchema,
  paginationQuerySchema,
  updateCitySchema,
} from "./cities.validation.js";

const router = Router();

// Public routes
router.get("/", validate(paginationQuerySchema), listCities);
router.get("/:id", validate(idParamSchema), getCityDetails);

// Admin routes
router.use(authenticate, authorize("admin"));
router.post("/", validate(createCitySchema), addCity);
router.patch("/:id", validate(updateCitySchema), editCity);
router.patch("/:id/activate", validate(idParamSchema), activateCity);
router.patch("/:id/deactivate", validate(idParamSchema), deactivateCity);

export default router;

