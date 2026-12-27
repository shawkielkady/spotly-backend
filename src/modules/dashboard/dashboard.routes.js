import { Router } from "express";

import authenticate from "../../middlewares/authenticate.js";
import authorize from "../../middlewares/authorize.js";
import {
  getBookingsChartController,
  getDashboardOverviewController,
  getPaymentsChartController,
  getRecentBookingsController,
  getRecentPaymentsController,
  getRecentSpacesController,
} from "./dashboard.controllers.js";

const router = Router();

router.use(authenticate, authorize("admin"));

router.get("/overview", getDashboardOverviewController);
router.get("/bookings-chart", getBookingsChartController);
router.get("/payments-chart", getPaymentsChartController);
router.get("/recent-bookings", getRecentBookingsController);
router.get("/recent-payments", getRecentPaymentsController);
router.get("/recent-spaces", getRecentSpacesController);

export default router;

