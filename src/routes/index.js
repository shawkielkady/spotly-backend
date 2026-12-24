import { Router } from "express";
import authRoutes from "../modules/auth/auth.routes.js";
import usersRoutes from "../modules/users/users.routes.js";
import categoriesRoutes from "../modules/categories/categories.routes.js";
import citiesRoutes from "../modules/cities/cities.routes.js";
import districtsRoutes from "../modules/districts/districts.routes.js";
import spacesRoutes from "../modules/spaces/spaces.routes.js";
import favoritesRoutes from "../modules/favorites/favorites.routes.js";
import bookingRoutes from "../modules/bookings/bookings.routes.js";
import paymentsRoutes from "../modules/payements/payments.routes.js";
import reviewsRoutes from "../modules/reviews/reviews.routes.js";
import settingsRoutes from "../modules/settings/settings.routes.js";
import complaintsRoutes from "../modules/complaints/complaints.routes.js";
const router = Router();

router.use("/auth", authRoutes);
router.use("/users", usersRoutes);
router.use("/categories", categoriesRoutes);
router.use("/cities", citiesRoutes);
router.use("/districts", districtsRoutes);
router.use("/spaces", spacesRoutes);
router.use("/favorites", favoritesRoutes);
router.use("/bookings", bookingRoutes);
router.use("/payments", paymentsRoutes);
router.use("/reviews", reviewsRoutes);
router.use("/settings", settingsRoutes);
router.use("/complaints", complaintsRoutes);

export default router;
