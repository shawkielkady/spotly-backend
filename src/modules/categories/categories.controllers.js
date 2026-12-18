import asyncHandler from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/ApiResponse.js";
import {
  createCategory,
  getActiveCategories,
  getActiveCategoryById,
  setCategoryActiveStatus,
  updateCategory,
} from "./categories.service.js";

const formatCategory = (category) => ({
  id: category._id,
  name: category.name,
  slug: category.slug,
  description: category.description,
  icon: category.icon,
  is_active: category.isActive,
  sort_order: category.sortOrder,
  created_at: category.createdAt,
  updated_at: category.updatedAt,
});

export const listCategories = asyncHandler(async (req, res) => {
  const { categories, pagination } = await getActiveCategories(
    req.validated.query,
  );

  res.status(200).json(
    new ApiResponse(200, "Categories retrieved successfully", {
      categories: categories.map(formatCategory),
      pagination,
    }),
  );
});

export const getCategoryDetails = asyncHandler(async (req, res) => {
  const category = await getActiveCategoryById(req.validated.params.id);

  res.status(200).json(
    new ApiResponse(200, "Category retrieved successfully", {
      category: formatCategory(category),
    }),
  );
});

export const addCategory = asyncHandler(async (req, res) => {
  const category = await createCategory(req.validated.body);

  res.status(201).json(
    new ApiResponse(201, "Category created successfully", {
      category: formatCategory(category),
    }),
  );
});

export const editCategory = asyncHandler(async (req, res) => {
  const category = await updateCategory(
    req.validated.params.id,
    req.validated.body,
  );

  res.status(200).json(
    new ApiResponse(200, "Category updated successfully", {
      category: formatCategory(category),
    }),
  );
});

export const activateCategory = asyncHandler(async (req, res) => {
  const category = await setCategoryActiveStatus(req.validated.params.id, true);

  res.status(200).json(
    new ApiResponse(200, "Category activated successfully", {
      category: formatCategory(category),
    }),
  );
});

export const deactivateCategory = asyncHandler(async (req, res) => {
  const category = await setCategoryActiveStatus(
    req.validated.params.id,
    false,
  );

  res.status(200).json(
    new ApiResponse(200, "Category deactivated successfully", {
      category: formatCategory(category),
    }),
  );
});

