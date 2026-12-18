import mongoose from "mongoose";

const imageSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
    },

    publicId: {
      type: String,
      default: null,
    },

    isCover: {
      type: Boolean,
      default: false,
    },

    sortOrder: {
      type: Number,
      default: 0,
    },
  },
  {
    _id: false,
  },
);

const spaceSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Space title is required"],
      trim: true,
      maxlength: 150,
    },

    description: {
      type: String,
      required: [true, "Space description is required"],
      trim: true,
    },

    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },

    city: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "City",
      required: true,
    },

    district: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "District",
      required: true,
    },

    address: {
      type: String,
      required: true,
      trim: true,
    },
    location: {
      type: {
        type: String,
        enum: ["Point"],
      },

      coordinates: {
        type: [Number],
        validate: {
          validator: (coordinates) =>
            coordinates == null || coordinates.length === 2,
          message: "Coordinates must contain longitude and latitude",
        },
      },
    },

    area: {
      type: Number,
      required: true,
      min: 1,
    },

    height: {
      type: Number,
      default: null,
      min: 0,
    },

    pricePerDay: {
      type: Number,
      required: true,
      min: 0,
    },

    minBookingDays: {
      type: Number,
      default: 1,
      min: 1,
    },

    amenities: {
      type: [String],
      default: [],
    },

    images: {
      type: [imageSchema],
      default: [],
    },

    status: {
      type: String,
      enum: ["draft", "published", "archived"],
      default: "draft",
    },

    isFeatured: {
      type: Boolean,
      default: false,
    },

    ratingAverage: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },

    reviewsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  },
);

// Geospatial index for location-based queries
spaceSchema.index({ location: "2dsphere" });

// Common filtering indexes
spaceSchema.index({ status: 1, city: 1, district: 1 });
spaceSchema.index({ category: 1, pricePerDay: 1 });
spaceSchema.index({ status: 1, isFeatured: 1, createdAt: -1 });

const Space = mongoose.model("Space", spaceSchema);

export default Space;
