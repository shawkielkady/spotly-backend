import jwt from "jsonwebtoken";

import User from "../modules/users/userModel.js";
import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";
import { env } from "../config/env.js";

const authenticate = asyncHandler(async (req, res, next) => {
  // 1. Get Authorization Header
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new ApiError(401, "Authentication required");
  }

  // 2. Extract Token
  const token = authHeader.split(" ")[1];

  if (!token) {
    throw new ApiError(401, "Authentication required");
  }

  // 3. Verify Token
  let decoded;

  try {
    decoded = jwt.verify(token, env.JWT_SECRET);
  } catch {
    throw new ApiError(401, "Invalid or expired token");
  }

  // 4. Find User
  const user = await User.findById(decoded.id);

  if (!user) {
    throw new ApiError(401, "User no longer exists");
  }

  // 5. Check Account Status
  if (!user.isActive) {
    throw new ApiError(403, "Account is deactivated");
  }

  // 6. Attach User to Request
  req.user = user;

  next();
});

export default authenticate;
