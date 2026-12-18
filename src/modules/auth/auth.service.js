import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

import User from "../users/userModel.js";
import ApiError from "../../utils/ApiError.js";
import { env } from "../../config/env.js";

export const registerUser = async (userData) => {
  // 1. Check if email already exists
  const existingUser = await User.findOne({
    email: userData.email,
  });

  if (existingUser) {
    throw new ApiError(409, "Email is already registered");
  }

  // 2. Hash password
  const saltRounds = 12;

  const hashedPassword = await bcrypt.hash(userData.password, saltRounds);

  // 3. Map request data to User Model fields
  const user = await User.create({
    fullName: userData.full_name,
    email: userData.email,
    phone: userData.phone,
    password: hashedPassword,
    agreedTermsAt: new Date(),
  });

  return user;
};

export const loginUser = async ({ email, password }) => {
  const user = await User.findOne({ email }).select("+password");

  if (!user) {
    throw new ApiError(401, "Invalid email or password");
  }

  if (!user.isActive) {
    throw new ApiError(403, "Account is deactivated");
  }

  const isPasswordValid = await bcrypt.compare(password, user.password);

  if (!isPasswordValid) {
    throw new ApiError(401, "Invalid email or password");
  }

  const token = jwt.sign(
    { id: user._id, role: user.role },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN },
  );

  return { user, token };
};
