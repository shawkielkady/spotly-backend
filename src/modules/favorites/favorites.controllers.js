import asyncHandler from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/ApiResponse.js";
import {
  addFavorite,
  getMyFavorites,
  removeFavorite,
} from "./favorites.service.js";

const formatRef = (doc) =>
  doc && typeof doc === "object" && doc._id
    ? { id: doc._id, name: doc.name, slug: doc.slug }
    : doc;

const formatFavoriteSpace = (space) => {
  const coverImage =
    space.images?.find((img) => img.isCover)?.url ||
    space.images?.[0]?.url ||
    null;

  return {
    id: space._id,
    title: space.title,
    description: space.description,
    category: formatRef(space.category),
    city: formatRef(space.city),
    district: formatRef(space.district),
    address: space.address,
    area: space.area,
    price_per_day: space.pricePerDay,
    cover_image: coverImage,
    rating_average: space.ratingAverage,
    reviews_count: space.reviewsCount,
  };
};

const formatFavorite = (favorite) => {
  const isPopulated =
    favorite.space && typeof favorite.space === "object" && favorite.space._id;

  return {
    id: favorite._id,
    space_id: isPopulated ? favorite.space._id : favorite.space,
    ...(isPopulated ? { space: formatFavoriteSpace(favorite.space) } : {}),
    created_at: favorite.createdAt,
  };
};

export const addToFavorites = asyncHandler(async (req, res) => {
  const favorite = await addFavorite(
    req.user._id,
    req.validated.params.spaceId,
  );

  res.status(201).json(
    new ApiResponse(201, "Space added to favorites", {
      favorite: formatFavorite(favorite),
    }),
  );
});

export const listMyFavorites = asyncHandler(async (req, res) => {
  const { favorites, pagination } = await getMyFavorites(
    req.user._id,
    req.validated.query,
  );

  res.status(200).json(
    new ApiResponse(200, "Favorites retrieved successfully", {
      favorites: favorites.map(formatFavorite),
      pagination,
    }),
  );
});

export const removeFromFavorites = asyncHandler(async (req, res) => {
  await removeFavorite(req.user._id, req.validated.params.spaceId);

  res
    .status(200)
    .json(new ApiResponse(200, "Space removed from favorites"));
});

