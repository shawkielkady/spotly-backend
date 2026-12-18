import asyncHandler from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/ApiResponse.js";
import {
  createDistrict,
  getActiveDistrictById,
  getActiveDistricts,
  setDistrictActiveStatus,
  updateDistrict,
} from "./districts.service.js";

const formatDistrict = (district) => {
  const isPopulatedCity =
    district.city && typeof district.city === "object" && district.city._id;

  return {
    id: district._id,
    name: district.name,
    slug: district.slug,
    city_id: isPopulatedCity ? district.city._id : district.city,
    city: isPopulatedCity
      ? {
          id: district.city._id,
          name: district.city.name,
          slug: district.city.slug,
        }
      : undefined,
    is_active: district.isActive,
    sort_order: district.sortOrder,
    created_at: district.createdAt,
    updated_at: district.updatedAt,
  };
};

export const listDistricts = asyncHandler(async (req, res) => {
  const { districts, pagination } = await getActiveDistricts(
    req.validated.query,
  );

  res.status(200).json(
    new ApiResponse(200, "Districts retrieved successfully", {
      districts: districts.map(formatDistrict),
      pagination,
    }),
  );
});

export const getDistrictDetails = asyncHandler(async (req, res) => {
  const district = await getActiveDistrictById(req.validated.params.id);

  res.status(200).json(
    new ApiResponse(200, "District retrieved successfully", {
      district: formatDistrict(district),
    }),
  );
});

export const addDistrict = asyncHandler(async (req, res) => {
  const district = await createDistrict(req.validated.body);

  res.status(201).json(
    new ApiResponse(201, "District created successfully", {
      district: formatDistrict(district),
    }),
  );
});

export const editDistrict = asyncHandler(async (req, res) => {
  const district = await updateDistrict(
    req.validated.params.id,
    req.validated.body,
  );

  res.status(200).json(
    new ApiResponse(200, "District updated successfully", {
      district: formatDistrict(district),
    }),
  );
});

export const activateDistrict = asyncHandler(async (req, res) => {
  const district = await setDistrictActiveStatus(req.validated.params.id, true);

  res.status(200).json(
    new ApiResponse(200, "District activated successfully", {
      district: formatDistrict(district),
    }),
  );
});

export const deactivateDistrict = asyncHandler(async (req, res) => {
  const district = await setDistrictActiveStatus(
    req.validated.params.id,
    false,
  );

  res.status(200).json(
    new ApiResponse(200, "District deactivated successfully", {
      district: formatDistrict(district),
    }),
  );
});

