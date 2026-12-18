import asyncHandler from "../../utils/asyncHandler.js";
import { loginUser, registerUser } from "./auth.service.js";

const formatUser = (user) => ({
  id: user._id,
  full_name: user.fullName,
  email: user.email,
  phone: user.phone,
  role: user.role,
});

export const register = asyncHandler(async (req, res) => {
  const user = await registerUser(req.validated.body);

  res.status(201).json({
    success: true,
    message: "Account created successfully",
    data: {
      user: formatUser(user),
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { user, token } = await loginUser(req.validated.body);

  res.status(200).json({
    success: true,
    message: "Logged in successfully",
    data: {
      token,
      user: formatUser(user),
    },
  });
});

export const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    message: "User retrieved successfully",
    data: {
      user: formatUser(req.user),
    },
  });
});
