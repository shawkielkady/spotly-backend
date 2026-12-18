import asyncHandler from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/ApiResponse.js";
import {
  createCity,
  getActiveCities,
  getActiveCityById,
  setCityActiveStatus,
  updateCity,
} from "./cities.service.js";

const formatCity = (city) => ({
  id: city._id,
  name: city.name,
  slug: city.slug,
  is_active: city.isActive,
  sort_order: city.sortOrder,
  created_at: city.createdAt,
  updated_at: city.updatedAt,
});

export const listCities = asyncHandler(async (req, res) => {
  const { cities, pagination } = await getActiveCities(req.validated.query);

  res.status(200).json(
    new ApiResponse(200, "Cities retrieved successfully", {
      cities: cities.map(formatCity),
      pagination,
    }),
  );
});

export const getCityDetails = asyncHandler(async (req, res) => {
  const city = await getActiveCityById(req.validated.params.id);

  res.status(200).json(
    new ApiResponse(200, "City retrieved successfully", {
      city: formatCity(city),
    }),
  );
});

export const addCity = asyncHandler(async (req, res) => {
  const city = await createCity(req.validated.body);

  res.status(201).json(
    new ApiResponse(201, "City created successfully", {
      city: formatCity(city),
    }),
  );
});

export const editCity = asyncHandler(async (req, res) => {
  const city = await updateCity(req.validated.params.id, req.validated.body);

  res.status(200).json(
    new ApiResponse(200, "City updated successfully", {
      city: formatCity(city),
    }),
  );
});

export const activateCity = asyncHandler(async (req, res) => {
  const city = await setCityActiveStatus(req.validated.params.id, true);

  res.status(200).json(
    new ApiResponse(200, "City activated successfully", {
      city: formatCity(city),
    }),
  );
});

export const deactivateCity = asyncHandler(async (req, res) => {
  const city = await setCityActiveStatus(req.validated.params.id, false);

  res.status(200).json(
    new ApiResponse(200, "City deactivated successfully", {
      city: formatCity(city),
    }),
  );
});

