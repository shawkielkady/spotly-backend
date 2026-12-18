import District from "../locations/districtModel.js";
import City from "../locations/cityModel.js";
import ApiError from "../../utils/ApiError.js";
import { getPagination, getPaginationMeta } from "../../utils/pagination.js";

const ensureActiveCity = async (cityId) => {
  const city = await City.findById(cityId);

  if (!city) {
    throw new ApiError(404, "City not found");
  }

  if (!city.isActive) {
    throw new ApiError(400, "Cannot assign district to an inactive city");
  }

  return city;
};

export const getActiveDistricts = async (query = {}) => {
  const { page, limit, skip } = getPagination(query);

  const activeCityFilter = { isActive: true };
  if (query.city_id) {
    activeCityFilter._id = query.city_id;
  }

  const activeCities = await City.find(activeCityFilter).select("_id");
  const activeCityIds = activeCities.map((c) => c._id);

  if (activeCityIds.length === 0) {
    return {
      districts: [],
      pagination: getPaginationMeta(0, page, limit),
    };
  }

  const filter = {
    isActive: true,
    city: { $in: activeCityIds },
  };

  const [districts, totalItems] = await Promise.all([
    District.find(filter)
      .populate("city", "name slug isActive")
      .sort({ sortOrder: 1, name: 1 })
      .skip(skip)
      .limit(limit),
    District.countDocuments(filter),
  ]);

  const pagination = getPaginationMeta(totalItems, page, limit);

  return { districts, pagination };
};

export const getActiveDistrictById = async (districtId) => {
  const district = await District.findOne({
    _id: districtId,
    isActive: true,
  }).populate("city", "name slug isActive");

  if (!district || !district.city || !district.city.isActive) {
    throw new ApiError(404, "District not found");
  }

  return district;
};

export const createDistrict = async (payload) => {
  await ensureActiveCity(payload.city_id);

  const existing = await District.findOne({
    city: payload.city_id,
    slug: payload.slug,
  });

  if (existing) {
    throw new ApiError(409, "District slug already exists in this city");
  }

  const district = await District.create({
    name: payload.name,
    slug: payload.slug,
    city: payload.city_id,
    sortOrder: payload.sort_order ?? 0,
  });

  return district.populate("city", "name slug isActive");
};

export const updateDistrict = async (districtId, payload) => {
  const district = await District.findById(districtId);
  if (!district) {
    throw new ApiError(404, "District not found");
  }

  let targetCityId = district.city;

  if (payload.city_id !== undefined) {
    await ensureActiveCity(payload.city_id);
    targetCityId = payload.city_id;
  }

  const targetSlug = payload.slug !== undefined ? payload.slug : district.slug;

  if (
    payload.slug !== undefined ||
    (payload.city_id !== undefined &&
      payload.city_id !== district.city.toString())
  ) {
    const duplicate = await District.findOne({
      city: targetCityId,
      slug: targetSlug,
      _id: { $ne: districtId },
    });

    if (duplicate) {
      throw new ApiError(409, "District slug already exists in this city");
    }
  }

  const allowedUpdates = {};
  if (payload.name !== undefined) allowedUpdates.name = payload.name;
  if (payload.slug !== undefined) allowedUpdates.slug = payload.slug;
  if (payload.city_id !== undefined) allowedUpdates.city = payload.city_id;
  if (payload.sort_order !== undefined) {
    allowedUpdates.sortOrder = payload.sort_order;
  }

  const updated = await District.findByIdAndUpdate(districtId, allowedUpdates, {
    returnDocument: "after",
    runValidators: true,
  }).populate("city", "name slug isActive");

  return updated;
};

export const setDistrictActiveStatus = async (districtId, isActive) => {
  const district = await District.findById(districtId);
  if (!district) {
    throw new ApiError(404, "District not found");
  }

  if (isActive) {
    const city = await City.findById(district.city);
    if (!city || !city.isActive) {
      throw new ApiError(
        400,
        "Cannot activate district while its city is inactive",
      );
    }
  }

  district.isActive = isActive;
  await district.save();

  return district.populate("city", "name slug isActive");
};

