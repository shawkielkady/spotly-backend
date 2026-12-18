import mongoose from "mongoose";

const settingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: "platform",
      unique: true,
      immutable: true,
    },

    serviceFeeType: {
      type: String,
      enum: ["fixed", "percentage"],
      default: "percentage",
    },

    serviceFeeValue: {
      type: Number,
      min: 0,
      default: 10,
    },

    vatPercentage: {
      type: Number,
      min: 0,
      max: 100,
      default: 14,
    },

    currency: {
      type: String,
      trim: true,
      maxlength: 10,
      default: "EGP",
    },

    instapayReceiverName: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },

    instapayReceiverPhone: {
      type: String,
      trim: true,
      maxlength: 20,
      default: "",
    },
  },
  {
    timestamps: true,
  },
);

const Settings = mongoose.model("Settings", settingsSchema);

export default Settings;

