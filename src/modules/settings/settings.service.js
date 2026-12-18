import Settings from "./settings.model.js";

export const DEFAULT_SETTINGS = {
  key: "platform",
  serviceFeeType: "percentage",
  serviceFeeValue: 10,
  vatPercentage: 14,
  currency: "EGP",
  instapayReceiverName: "",
  instapayReceiverPhone: "",
};

export const getOrCreateSettings = async () => {
  const existing = await Settings.findOne({ key: "platform" });

  if (existing) {
    return existing;
  }

  try {
    const created = await Settings.create(DEFAULT_SETTINGS);
    return created;
  } catch (error) {
    if (error.code === 11000) {
      const concurrent = await Settings.findOne({ key: "platform" });
      if (concurrent) {
        return concurrent;
      }
    }

    throw error;
  }
};

export const updatePlatformSettings = async (payload) => {
  await getOrCreateSettings();

  const allowedUpdates = {};

  if (payload.service_fee_type !== undefined) {
    allowedUpdates.serviceFeeType = payload.service_fee_type;
  }

  if (payload.service_fee_value !== undefined) {
    allowedUpdates.serviceFeeValue = payload.service_fee_value;
  }

  if (payload.vat_percentage !== undefined) {
    allowedUpdates.vatPercentage = payload.vat_percentage;
  }

  if (payload.currency !== undefined) {
    allowedUpdates.currency = payload.currency;
  }

  if (payload.instapay_receiver_name !== undefined) {
    allowedUpdates.instapayReceiverName = payload.instapay_receiver_name;
  }

  if (payload.instapay_receiver_phone !== undefined) {
    allowedUpdates.instapayReceiverPhone = payload.instapay_receiver_phone;
  }

  const updated = await Settings.findOneAndUpdate(
    { key: "platform" },
    { $set: allowedUpdates },
    { returnDocument: "after", runValidators: true },
  );

  return updated;
};

