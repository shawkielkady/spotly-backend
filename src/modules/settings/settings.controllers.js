import asyncHandler from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/ApiResponse.js";
import {
  getOrCreateSettings,
  updatePlatformSettings,
} from "./settings.service.js";

const formatPublicSettings = (settings) => ({
  service_fee_type: settings.serviceFeeType,
  service_fee_value: settings.serviceFeeValue,
  vat_percentage: settings.vatPercentage,
  currency: settings.currency,
  instapay_receiver_name: settings.instapayReceiverName,
  instapay_receiver_phone: settings.instapayReceiverPhone,
});

const formatAdminSettings = (settings) => ({
  id: settings._id,
  key: settings.key,
  ...formatPublicSettings(settings),
  created_at: settings.createdAt,
  updated_at: settings.updatedAt,
});

export const getPublicSettingsController = asyncHandler(async (req, res) => {
  const settings = await getOrCreateSettings();

  res.status(200).json(
    new ApiResponse(200, "Settings retrieved successfully", {
      settings: formatPublicSettings(settings),
    }),
  );
});

export const getAdminSettingsController = asyncHandler(async (req, res) => {
  const settings = await getOrCreateSettings();

  res.status(200).json(
    new ApiResponse(200, "Settings retrieved successfully", {
      settings: formatAdminSettings(settings),
    }),
  );
});

export const updateSettingsController = asyncHandler(async (req, res) => {
  const settings = await updatePlatformSettings(req.validated.body);

  res.status(200).json(
    new ApiResponse(200, "Settings updated successfully", {
      settings: formatAdminSettings(settings),
    }),
  );
});

