import City from "../locations/cityModel.js";
import ApiError from "../../utils/ApiError.js";
import { getPagination, getPaginationMeta } from "../../utils/pagination.js";

export const getActiveCities = async (query = {}) => {
  const { page, limit, skip } = getPagination(query);
  const filter = { isActive: true };

  const [cities, totalItems] = await Promise.all([
    City.find(filter).sort({ sortOrder: 1, name: 1 }).skip(skip).limit(limit),
    City.countDocuments(filter),
  ]);

  const pagination = getPaginationMeta(totalItems, page, limit);

  return { cities, pagination };
};

export const getActiveCityById = async (cityId) => {
  const city = await City.findOne({
    _id: cityId,
    isActive: true,
  });

  if (!city) {
    throw new ApiError(404, "City not found");
  }

  return city;
};

export const createCity = async (payload) => {
  const existing = await City.findOne({ slug: payload.slug });
  if (existing) {
    throw new ApiError(409, "City slug already exists");
  }

  const city = await City.create({
    name: payload.name,
    slug: payload.slug,
    sortOrder: payload.sort_order ?? 0,
  });

  return city;
};

export const updateCity = async (cityId, payload) => {
  const city = await City.findById(cityId);
  if (!city) {
    throw new ApiError(404, "City not found");
  }

  if (payload.slug !== undefined && payload.slug !== city.slug) {
    const duplicate = await City.findOne({
      slug: payload.slug,
      _id: { $ne: cityId },
    });
    if (duplicate) {
      throw new ApiError(409, "City slug already exists");
    }
  }

  const allowedUpdates = {};
  if (payload.name !== undefined) allowedUpdates.name = payload.name;
  if (payload.slug !== undefined) allowedUpdates.slug = payload.slug;
  if (payload.sort_order !== undefined) {
    allowedUpdates.sortOrder = payload.sort_order;
  }

  const updated = await City.findByIdAndUpdate(cityId, allowedUpdates, {
    returnDocument: "after",
    runValidators: true,
  });

  return updated;
};

export const setCityActiveStatus = async (cityId, isActive) => {
  const city = await City.findByIdAndUpdate(
    cityId,
    { isActive },
    { returnDocument: "after", runValidators: true },
  );

  if (!city) {
    throw new ApiError(404, "City not found");
  }

  return city;
};

