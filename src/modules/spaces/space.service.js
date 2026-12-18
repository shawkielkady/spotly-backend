import Category from "../categories/categoryModel.js";
import City from "../locations/cityModel.js";
import District from "../locations/districtModel.js";

import ApiError from "../../utils/ApiError.js";
import uploadToCloudinary from "../../utils/uploadToCloudinary.js";
import deleteFromCloudinary from "../../utils/deleteFromCloudinary.js";
import { getPagination, getPaginationMeta } from "../../utils/pagination.js";
import Space from "./spaceModel.js";
const validateSpaceRelations = async ({ category, city, district }) => {
  const [categoryExists, cityExists, districtExists] = await Promise.all([
    Category.findOne({ _id: category, isActive: true }),
    City.findOne({ _id: city, isActive: true }),
    District.findOne({ _id: district, city, isActive: true }),
  ]);

  if (!categoryExists) {
    throw new ApiError(400, "Invalid or inactive category");
  }

  if (!cityExists) {
    throw new ApiError(400, "Invalid or inactive city");
  }

  if (!districtExists) {
    throw new ApiError(
      400,
      "Invalid or inactive district for the selected city",
    );
  }
};
const uploadSpaceImages = async (files = []) => {
  const uploadedImages = [];

  try {
    for (const [index, file] of files.entries()) {
      const uploadedImage = await uploadToCloudinary(file.buffer);

      uploadedImages.push({
        url: uploadedImage.url,
        publicId: uploadedImage.publicId,
        isCover: index === 0,
        sortOrder: index,
      });
    }

    return uploadedImages;
  } catch (error) {
    // Delete successfully uploaded images if a later upload fails.
    await Promise.allSettled(
      uploadedImages.map((image) => deleteFromCloudinary(image.publicId)),
    );

    throw error;
  }
};
const createSpace = async (data, files = []) => {
  await validateSpaceRelations({
    category: data.category,
    city: data.city,
    district: data.district,
  });

  let uploadedImages = [];

  try {
    uploadedImages = await uploadSpaceImages(files);

    const spaceData = {
      title: data.title,
      description: data.description,
      category: data.category,
      city: data.city,
      district: data.district,
      address: data.address,
      area: data.area,
      height: data.height ?? null,
      pricePerDay: data.price_per_day,
      minBookingDays: data.min_booking_days ?? 1,
      amenities: data.amenities ?? [],
      images: uploadedImages,
      status: "draft",
    };

    if (data.longitude !== undefined && data.latitude !== undefined) {
      spaceData.location = {
        type: "Point",
        coordinates: [data.longitude, data.latitude],
      };
    }

    const space = await Space.create(spaceData);

    return space;
  } catch (error) {
    await Promise.allSettled(
      uploadedImages.map((image) => deleteFromCloudinary(image.publicId)),
    );

    throw error;
  }
};
const updateSpace = async (spaceId, data, files = []) => {
  const space = await Space.findById(spaceId);

  if (!space) {
    throw new ApiError(404, "Space not found");
  }

  // Validate relations only if they are being updated.
  const category = data.category ?? space.category;
  const city = data.city ?? space.city;
  const district = data.district ?? space.district;

  if (data.category || data.city || data.district) {
    await validateSpaceRelations({ category, city, district });
  }

  const uploadedImages = [];

  try {
    if (files.length > 0) {
      const newImages = await uploadSpaceImages(files);
      uploadedImages.push(...newImages);
    }

    const updates = {
      title: data.title,
      description: data.description,
      category,
      city,
      district,
      address: data.address,
      area: data.area,
      height: data.height,
      pricePerDay: data.price_per_day,
      minBookingDays: data.min_booking_days,
      amenities: data.amenities,
    };

    // Remove undefined fields to preserve existing values.
    Object.keys(updates).forEach((key) => {
      if (updates[key] === undefined) {
        delete updates[key];
      }
    });

    if (data.longitude !== undefined && data.latitude !== undefined) {
      updates.location = {
        type: "Point",
        coordinates: [data.longitude, data.latitude],
      };
    }

    if (uploadedImages.length > 0) {
      const existingImages = space.images;

      updates.images = [...existingImages, ...uploadedImages].map(
        (image, index) => ({
          ...(image.toObject?.() ?? image),
          isCover: index === 0,
          sortOrder: index,
        }),
      );
    }

    Object.assign(space, updates);

    await space.save();

    return space;
  } catch (error) {
    await Promise.allSettled(
      uploadedImages.map((image) => deleteFromCloudinary(image.publicId)),
    );

    throw error;
  }
};
const updateSpaceStatus = async (spaceId, status) => {
  const space = await Space.findById(spaceId);

  if (!space) {
    throw new ApiError(404, "Space not found");
  }

  space.status = status;

  await space.save();

  return space;
};
const getPublicSpaces = async (query) => {
  const { page, limit, skip } = getPagination(query);

  const filter = {
    status: "published",
  };

  if (query.category) filter.category = query.category;
  if (query.city) filter.city = query.city;
  if (query.district) filter.district = query.district;

  if (query.search) {
    const searchRegex = new RegExp(
      query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i",
    );

    filter.$or = [
      { title: searchRegex },
      { description: searchRegex },
      { address: searchRegex },
    ];
  }

  if (query.min_price !== undefined || query.max_price !== undefined) {
    filter.pricePerDay = {};

    if (query.min_price !== undefined) {
      filter.pricePerDay.$gte = query.min_price;
    }

    if (query.max_price !== undefined) {
      filter.pricePerDay.$lte = query.max_price;
    }
  }

  const sortOptions = {
    newest: { createdAt: -1 },
    price_asc: { pricePerDay: 1 },
    price_desc: { pricePerDay: -1 },
  };

  const [spaces, total] = await Promise.all([
    Space.find(filter).sort(sortOptions[query.sort_by]).skip(skip).limit(limit),

    Space.countDocuments(filter),
  ]);

  return {
    spaces,
    pagination: getPaginationMeta(total, page, limit),
  };
};
const getSpaceById = async (spaceId, { includeAllStatuses = false } = {}) => {
  const filter = includeAllStatuses
    ? { _id: spaceId }
    : { _id: spaceId, status: "published" };

  const space = await Space.findOne(filter);

  if (!space) {
    throw new ApiError(404, "Space not found");
  }

  return space;
};
const getFeaturedSpaces = async (query = {}) => {
  const { page, limit, skip } = getPagination(query);

  const filter = {
    status: "published",
    isFeatured: true,
  };

  const [spaces, total] = await Promise.all([
    Space.find(filter)
      .sort({ updatedAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Space.countDocuments(filter),
  ]);

  return {
    spaces,
    pagination: getPaginationMeta(total, page, limit),
  };
};
const updateSpaceFeatured = async (spaceId, isFeatured) => {
  const space = await Space.findById(spaceId);

  if (!space) {
    throw new ApiError(404, "Space not found");
  }

  if (isFeatured && space.status !== "published") {
    throw new ApiError(
      400,
      "Only published spaces can be marked as featured",
    );
  }

  space.isFeatured = isFeatured;
  await space.save();

  return space;
};
export {
  validateSpaceRelations,
  uploadSpaceImages,
  createSpace,
  updateSpace,
  updateSpaceStatus,
  getPublicSpaces,
  getSpaceById,
  getFeaturedSpaces,
  updateSpaceFeatured,
};
