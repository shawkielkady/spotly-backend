import { Router } from "express";

import validate from "../../middlewares/validate.js";
import { loginSchema, registerSchema } from "./auth.validation.js";
import { login, register } from "./auth.controllers.js";

const router = Router();

router.post("/register", validate(registerSchema), register);
router.post("/login", validate(loginSchema), login);

export default router;
