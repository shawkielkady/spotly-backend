import asyncHandler from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/ApiResponse.js";

import {
  createSpace,
  getFeaturedSpaces,
  getPublicSpaces,
  getSpaceById,
  updateSpace,
  updateSpaceFeatured,
  updateSpaceStatus,
} from "./space.service.js";

const formatSpace = (space) => ({
  id: space._id,
  title: space.title,
  description: space.description,
  category: space.category,
  city: space.city,
  district: space.district,
  address: space.address,
  location: space.location,
  area: space.area,
  height: space.height,
  price_per_day: space.pricePerDay,
  min_booking_days: space.minBookingDays,
  amenities: space.amenities,
  images: space.images,
  status: space.status,
  is_featured: space.isFeatured,
  rating_average: space.ratingAverage,
  reviews_count: space.reviewsCount,
  created_at: space.createdAt,
  updated_at: space.updatedAt,
});

export const createSpaceController = asyncHandler(async (req, res) => {
  const space = await createSpace(req.validated.body, req.files);

  res.status(201).json(
    new ApiResponse(201, "Space created successfully", {
      space: formatSpace(space),
    }),
  );
});
export const updateSpaceController = asyncHandler(async (req, res) => {
  const space = await updateSpace(req.params.id, req.validated.body, req.files);

  res.status(200).json(
    new ApiResponse(200, "Space updated successfully", {
      space: formatSpace(space),
    }),
  );
});
export const updateSpaceStatusController = asyncHandler(async (req, res) => {
  const space = await updateSpaceStatus(
    req.params.id,
    req.validated.body.status,
  );

  res.status(200).json(
    new ApiResponse(200, "Space status updated successfully", {
      space: formatSpace(space),
    }),
  );
});
export const getPublicSpacesController = asyncHandler(async (req, res) => {
  const result = await getPublicSpaces(req.validated.query);

  res.status(200).json(
    new ApiResponse(200, "Spaces retrieved successfully", {
      spaces: result.spaces.map(formatSpace),
      pagination: result.pagination,
    }),
  );
});
export const getSpaceDetailsController = asyncHandler(async (req, res) => {
  const includeAllStatuses = req.user?.role === "admin";
  const space = await getSpaceById(req.validated.params.id, {
    includeAllStatuses,
  });

  res.status(200).json(
    new ApiResponse(200, "Space retrieved successfully", {
      space: formatSpace(space),
    }),
  );
});
export const getFeaturedSpacesController = asyncHandler(async (req, res) => {
  const result = await getFeaturedSpaces(req.validated.query);

  res.status(200).json(
    new ApiResponse(200, "Featured spaces retrieved successfully", {
      spaces: result.spaces.map(formatSpace),
      pagination: result.pagination,
    }),
  );
});
export const updateSpaceFeaturedController = asyncHandler(async (req, res) => {
  const space = await updateSpaceFeatured(
    req.validated.params.id,
    req.validated.body.is_featured,
  );

  res.status(200).json(
    new ApiResponse(200, "Space featured status updated successfully", {
      space: formatSpace(space),
    }),
  );
});
