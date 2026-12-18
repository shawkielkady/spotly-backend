import Favorite from "./favoriteModel.js";
import Space from "../spaces/spaceModel.js";
import ApiError from "../../utils/ApiError.js";
import { getPagination, getPaginationMeta } from "../../utils/pagination.js";

export const addFavorite = async (userId, spaceId) => {
  const space = await Space.findById(spaceId);

  if (!space) {
    throw new ApiError(404, "Space not found");
  }

  if (space.status !== "published") {
    throw new ApiError(400, "Only published spaces can be added to favorites");
  }

  const existing = await Favorite.findOne({ user: userId, space: spaceId });
  if (existing) {
    throw new ApiError(409, "Space is already in favorites");
  }

  try {
    const favorite = await Favorite.create({ user: userId, space: spaceId });
    return favorite;
  } catch (error) {
    if (error.code === 11000) {
      throw new ApiError(409, "Space is already in favorites");
    }
    throw error;
  }
};

export const getMyFavorites = async (userId, query = {}) => {
  const { page, limit, skip } = getPagination(query);

  const userFavorites = await Favorite.find({ user: userId })
    .select("space")
    .lean();

  if (userFavorites.length === 0) {
    return {
      favorites: [],
      pagination: getPaginationMeta(0, page, limit),
    };
  }

  const favoritedSpaceIds = userFavorites.map((fav) => fav.space);
  const publishedSpaces = await Space.find({
    _id: { $in: favoritedSpaceIds },
    status: "published",
  })
    .select("_id")
    .lean();

  const publishedSpaceIds = publishedSpaces.map((s) => s._id);

  if (publishedSpaceIds.length === 0) {
    return {
      favorites: [],
      pagination: getPaginationMeta(0, page, limit),
    };
  }

  const filter = {
    user: userId,
    space: { $in: publishedSpaceIds },
  };

  const [favorites, totalItems] = await Promise.all([
    Favorite.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate({
        path: "space",
        populate: [
          { path: "category", select: "name slug" },
          { path: "city", select: "name slug" },
          { path: "district", select: "name slug" },
        ],
      }),
    Favorite.countDocuments(filter),
  ]);

  return {
    favorites,
    pagination: getPaginationMeta(totalItems, page, limit),
  };
};

export const removeFavorite = async (userId, spaceId) => {
  const deleted = await Favorite.findOneAndDelete({
    user: userId,
    space: spaceId,
  });

  if (!deleted) {
    throw new ApiError(404, "Favorite not found");
  }

  return deleted;
};

