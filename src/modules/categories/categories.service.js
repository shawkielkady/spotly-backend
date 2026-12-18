import Category from "./categoryModel.js";
import ApiError from "../../utils/ApiError.js";
import { getPagination, getPaginationMeta } from "../../utils/pagination.js";

export const getActiveCategories = async (query = {}) => {
  const { page, limit, skip } = getPagination(query);
  const filter = { isActive: true };

  const [categories, totalItems] = await Promise.all([
    Category.find(filter)
      .sort({ sortOrder: 1, name: 1 })
      .skip(skip)
      .limit(limit),
    Category.countDocuments(filter),
  ]);

  const pagination = getPaginationMeta(totalItems, page, limit);

  return { categories, pagination };
};

export const getActiveCategoryById = async (categoryId) => {
  const category = await Category.findOne({
    _id: categoryId,
    isActive: true,
  });

  if (!category) {
    throw new ApiError(404, "Category not found");
  }

  return category;
};

export const createCategory = async (payload) => {
  const existing = await Category.findOne({ slug: payload.slug });
  if (existing) {
    throw new ApiError(409, "Category slug already exists");
  }

  const category = await Category.create({
    name: payload.name,
    slug: payload.slug,
    description: payload.description ?? "",
    icon: payload.icon ?? null,
    sortOrder: payload.sort_order ?? 0,
  });

  return category;
};

export const updateCategory = async (categoryId, payload) => {
  const category = await Category.findById(categoryId);
  if (!category) {
    throw new ApiError(404, "Category not found");
  }

  if (payload.slug !== undefined && payload.slug !== category.slug) {
    const duplicate = await Category.findOne({
      slug: payload.slug,
      _id: { $ne: categoryId },
    });
    if (duplicate) {
      throw new ApiError(409, "Category slug already exists");
    }
  }

  const allowedUpdates = {};
  if (payload.name !== undefined) allowedUpdates.name = payload.name;
  if (payload.slug !== undefined) allowedUpdates.slug = payload.slug;
  if (payload.description !== undefined) {
    allowedUpdates.description = payload.description;
  }
  if (payload.icon !== undefined) allowedUpdates.icon = payload.icon;
  if (payload.sort_order !== undefined) {
    allowedUpdates.sortOrder = payload.sort_order;
  }

  const updated = await Category.findByIdAndUpdate(categoryId, allowedUpdates, {
    returnDocument: "after",
    runValidators: true,
  });

  return updated;
};

export const setCategoryActiveStatus = async (categoryId, isActive) => {
  const category = await Category.findByIdAndUpdate(
    categoryId,
    { isActive },
    { returnDocument: "after", runValidators: true },
  );

  if (!category) {
    throw new ApiError(404, "Category not found");
  }

  return category;
};

