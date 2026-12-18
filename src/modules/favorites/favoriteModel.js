import mongoose from "mongoose";

const favoriteSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    space: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Space",
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

// Prevent the same user from favoriting
// the same space more than once
favoriteSchema.index({ user: 1, space: 1 }, { unique: true });

// Get a user's favorites sorted by newest
favoriteSchema.index({ user: 1, createdAt: -1 });

const Favorite = mongoose.model("Favorite", favoriteSchema);

export default Favorite;
