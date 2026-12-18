import asyncHandler from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/ApiResponse.js";
import {
  changeUserPassword,
  getAllUsers,
  getCurrentUserProfile,
  getUserById,
  setUserActiveStatus,
  updateCurrentUserProfile,
} from "./users.service.js";

const formatUser = (user) => ({
  id: user._id,
  full_name: user.fullName,
  email: user.email,
  phone: user.phone,
  role: user.role,
  avatar: user.avatar,
  is_active: user.isActive,
  created_at: user.createdAt,
  updated_at: user.updatedAt,
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await getCurrentUserProfile(req.user._id);

  res
    .status(200)
    .json(
      new ApiResponse(200, "Profile retrieved successfully", {
        user: formatUser(user),
      }),
    );
});

export const updateMe = asyncHandler(async (req, res) => {
  const user = await updateCurrentUserProfile(req.user._id, req.validated.body);

  res
    .status(200)
    .json(
      new ApiResponse(200, "Profile updated successfully", {
        user: formatUser(user),
      }),
    );
});

export const changePassword = asyncHandler(async (req, res) => {
  await changeUserPassword(req.user._id, req.validated.body);

  res
    .status(200)
    .json(new ApiResponse(200, "Password changed successfully"));
});

export const listUsers = asyncHandler(async (req, res) => {
  const { users, pagination } = await getAllUsers(req.validated.query);

  res.status(200).json(
    new ApiResponse(200, "Users retrieved successfully", {
      users: users.map(formatUser),
      pagination,
    }),
  );
});

export const getUserDetails = asyncHandler(async (req, res) => {
  const user = await getUserById(req.validated.params.id);

  res.status(200).json(
    new ApiResponse(200, "User retrieved successfully", {
      user: formatUser(user),
    }),
  );
});

export const activateUser = asyncHandler(async (req, res) => {
  const user = await setUserActiveStatus(
    req.validated.params.id,
    true,
    req.user._id,
  );

  res.status(200).json(
    new ApiResponse(200, "User activated successfully", {
      user: formatUser(user),
    }),
  );
});

export const deactivateUser = asyncHandler(async (req, res) => {
  const user = await setUserActiveStatus(
    req.validated.params.id,
    false,
    req.user._id,
  );

  res.status(200).json(
    new ApiResponse(200, "User deactivated successfully", {
      user: formatUser(user),
    }),
  );
});

