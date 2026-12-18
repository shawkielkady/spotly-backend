import bcrypt from "bcrypt";

import User from "./userModel.js";
import ApiError from "../../utils/ApiError.js";
import { getPagination, getPaginationMeta } from "../../utils/pagination.js";

const SALT_ROUNDS = 12;

const SORT_OPTIONS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  name_asc: { fullName: 1 },
  name_desc: { fullName: -1 },
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getCurrentUserProfile = async (userId) => {
  const user = await User.findById(userId).select("-password");

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  return user;
};

export const updateCurrentUserProfile = async (userId, payload) => {
  const allowedUpdates = {};

  if (payload.full_name !== undefined) {
    allowedUpdates.fullName = payload.full_name;
  }

  if (payload.phone !== undefined) {
    allowedUpdates.phone = payload.phone;
  }

  if (payload.avatar !== undefined) {
    allowedUpdates.avatar = payload.avatar;
  }

  const updatedUser = await User.findByIdAndUpdate(userId, allowedUpdates, {
    returnDocument: "after",
    runValidators: true,
  }).select("-password");

  if (!updatedUser) {
    throw new ApiError(404, "User not found");
  }

  return updatedUser;
};

export const changeUserPassword = async (
  userId,
  { current_password, new_password },
) => {
  const user = await User.findById(userId).select("+password");

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  const isCurrentPasswordValid = await bcrypt.compare(
    current_password,
    user.password,
  );

  if (!isCurrentPasswordValid) {
    throw new ApiError(401, "Current password is incorrect");
  }

  user.password = await bcrypt.hash(new_password, SALT_ROUNDS);
  await user.save();
};

export const getAllUsers = async (query = {}) => {
  const { page, limit, skip } = getPagination(query);

  const filter = {};

  if (query.role) {
    filter.role = query.role;
  }

  if (query.is_active !== undefined) {
    filter.isActive = query.is_active === "true";
  }

  if (query.search) {
    const safeRegex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [
      { fullName: safeRegex },
      { email: safeRegex },
      { phone: safeRegex },
    ];
  }

  const sort = SORT_OPTIONS[query.sort] || SORT_OPTIONS.newest;

  const [users, totalItems] = await Promise.all([
    User.find(filter).select("-password").sort(sort).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  const pagination = getPaginationMeta(totalItems, page, limit);

  return { users, pagination };
};

export const getUserById = async (userId) => {
  const user = await User.findById(userId).select("-password");

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  return user;
};

export const setUserActiveStatus = async (
  targetUserId,
  isActive,
  currentAdminId,
) => {
  const user = await User.findById(targetUserId).select("-password");

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  if (!isActive) {
    if (user._id.equals(currentAdminId)) {
      throw new ApiError(400, "You cannot deactivate your own account");
    }

    if (user.role === "admin") {
      throw new ApiError(403, "Admin accounts cannot be deactivated");
    }
  }

  user.isActive = isActive;
  await user.save();

  return user;
};

