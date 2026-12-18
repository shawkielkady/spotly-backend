import { Router } from "express";

import authenticate from "../../middlewares/authenticate.js";
import authorize from "../../middlewares/authorize.js";
import validate from "../../middlewares/validate.js";
import {
  addToFavorites,
  listMyFavorites,
  removeFromFavorites,
} from "./favorites.controllers.js";
import {
  paginationQuerySchema,
  spaceIdParamSchema,
} from "./favorites.validation.js";

const router = Router();

router.use(authenticate, authorize("client"));

router.get("/", validate(paginationQuerySchema), listMyFavorites);
router.post("/:spaceId", validate(spaceIdParamSchema), addToFavorites);
router.delete("/:spaceId", validate(spaceIdParamSchema), removeFromFavorites);

export default router;

