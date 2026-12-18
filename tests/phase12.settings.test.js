import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import dns from "node:dns";
import { Writable } from "node:stream";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

import app from "../src/app.js";
import { env } from "../src/config/env.js";
import cloudinary from "../src/config/cloudinary.js";
import User from "../src/modules/users/userModel.js";
import Category from "../src/modules/categories/categoryModel.js";
import City from "../src/modules/locations/cityModel.js";
import District from "../src/modules/locations/districtModel.js";
import Space from "../src/modules/spaces/spaceModel.js";
import Booking from "../src/modules/bookings/bookingModel.js";
import Payment from "../src/modules/payements/payementModel.js";
import Settings from "../src/modules/settings/settings.model.js";

const TEST_DB_NAME = "spotly_phase12_test";

const originalUploadStream = cloudinary.uploader.upload_stream;
const originalDestroy = cloudinary.uploader.destroy;

const mockCloudinary = () => {
  cloudinary.uploader.upload_stream = (options, callback) =>
    new Writable({
      write(chunk, encoding, next) {
        next();
      },
      final(next) {
        callback(null, {
          secure_url: "https://res.cloudinary.com/demo/image/upload/mock.png",
          public_id: "spotly/payments/mock",
        });
        next();
      },
    });

  cloudinary.uploader.destroy = async () => ({ result: "ok" });
};

const restoreCloudinary = () => {
  cloudinary.uploader.upload_stream = originalUploadStream;
  cloudinary.uploader.destroy = originalDestroy;
};

const makeToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, env.JWT_SECRET, {
    expiresIn: "1h",
  });

const addDaysIso = (daysFromToday) => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + daysFromToday);
  return d.toISOString();
};

const jsonReq = async (baseUrl, method, path, { token, body } = {}) => {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json();
  return { status: res.status, data };
};

describe("Phase 12 — Settings Module Integration Tests", () => {
  let server;
  let baseUrl;
  let fixtures;

  before(async () => {
    if (env.NODE_ENV === "development") {
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
    }

    await mongoose.connect(env.MONGODB_URI, { dbName: TEST_DB_NAME });
    assert.equal(mongoose.connection.name, TEST_DB_NAME);

    mockCloudinary();

    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api/v1`;

    const passwordHash = await bcrypt.hash("Password123!", 10);
    const [admin, client] = await User.create([
      {
        fullName: "Settings Admin",
        email: "set.admin@spotly.test",
        phone: "01000000401",
        password: passwordHash,
        role: "admin",
        agreedTermsAt: new Date(),
      },
      {
        fullName: "Settings Client",
        email: "set.client@spotly.test",
        phone: "01000000402",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      },
    ]);

    const category = await Category.create({
      name: "Kiosk",
      slug: "set-kiosk",
      isActive: true,
    });
    const city = await City.create({
      name: "Cairo",
      slug: "set-cairo",
      isActive: true,
    });
    const district = await District.create({
      name: "Maadi",
      slug: "set-maadi",
      city: city._id,
      isActive: true,
    });
    const space = await Space.create({
      title: "Settings Test Space",
      description: "Desc",
      category: category._id,
      city: city._id,
      district: district._id,
      address: "Addr",
      area: 30,
      pricePerDay: 1000,
      minBookingDays: 1,
      status: "published",
    });

    fixtures = {
      adminToken: makeToken(admin),
      clientToken: makeToken(client),
      space,
    };
  });

  beforeEach(async () => {
    await Payment.deleteMany({});
    await Booking.deleteMany({});
    await Settings.deleteMany({});
  });

  after(async () => {
    restoreCloudinary();
    if (mongoose.connection.name === TEST_DB_NAME) {
      await mongoose.connection.dropDatabase();
    }
    server?.close();
    await mongoose.disconnect();
  });

  // ==================== 1. SINGLETON, PUBLIC & ADMIN SETTINGS ====================
  describe("1. Settings Retrieval, Concurrency & Admin Updates", () => {
    it("Public GET /settings returns defaults, creates document only once, and excludes internal metadata", async () => {
      const res = await jsonReq(baseUrl, "GET", "/settings");
      assert.equal(res.status, 200);
      assert.equal(res.data.success, true);

      const s = res.data.data.settings;
      assert.deepEqual(Object.keys(s).sort(), [
        "currency",
        "instapay_receiver_name",
        "instapay_receiver_phone",
        "service_fee_type",
        "service_fee_value",
        "vat_percentage",
      ]);
      assert.equal(s.service_fee_type, "percentage");
      assert.equal(s.service_fee_value, 10);
      assert.equal(s.vat_percentage, 14);
      assert.equal(s.currency, "EGP");

      await jsonReq(baseUrl, "GET", "/settings");
      const count = await Settings.countDocuments({});
      assert.equal(count, 1);
    });

    it("Concurrent initialization creates only one platform document", async () => {
      const results = await Promise.all(
        Array.from({ length: 5 }, () => jsonReq(baseUrl, "GET", "/settings")),
      );
      assert.ok(results.every((r) => r.status === 200));
      const count = await Settings.countDocuments({ key: "platform" });
      assert.equal(count, 1);
    });

    it("Enforces auth (401) and admin role (403) on admin endpoints", async () => {
      const unauthPatch = await jsonReq(baseUrl, "PATCH", "/settings", {
        body: { vat_percentage: 15 },
      });
      assert.equal(unauthPatch.status, 401);

      const unauthAdminGet = await jsonReq(baseUrl, "GET", "/settings/admin");
      assert.equal(unauthAdminGet.status, 401);

      const clientPatch = await jsonReq(baseUrl, "PATCH", "/settings", {
        token: fixtures.clientToken,
        body: { vat_percentage: 15 },
      });
      assert.equal(clientPatch.status, 403);

      const clientAdminGet = await jsonReq(baseUrl, "GET", "/settings/admin", {
        token: fixtures.clientToken,
      });
      assert.equal(clientAdminGet.status, 403);
    });

    it("Admin can view /settings/admin and update all allowed settings", async () => {
      const updateRes = await jsonReq(baseUrl, "PATCH", "/settings", {
        token: fixtures.adminToken,
        body: {
          service_fee_type: "fixed",
          service_fee_value: 250,
          vat_percentage: 15,
          currency: "USD",
          instapay_receiver_name: "Spotly Co",
          instapay_receiver_phone: "01012345678",
        },
      });
      assert.equal(updateRes.status, 200);
      const updated = updateRes.data.data.settings;
      assert.equal(updated.key, "platform");
      assert.equal(updated.service_fee_type, "fixed");
      assert.equal(updated.service_fee_value, 250);
      assert.equal(updated.vat_percentage, 15);
      assert.equal(updated.currency, "USD");
      assert.equal(updated.instapay_receiver_name, "Spotly Co");
      assert.equal(updated.instapay_receiver_phone, "01012345678");

      const adminGet = await jsonReq(baseUrl, "GET", "/settings/admin", {
        token: fixtures.adminToken,
      });
      assert.equal(adminGet.status, 200);
      assert.equal(adminGet.data.data.settings.currency, "USD");
    });

    it("Rejects unknown fields, immutable key updates, and invalid values (400)", async () => {
      for (const badBody of [
        { unknown_field: "x" },
        { key: "other" },
        { service_fee_type: "tiered" },
        { service_fee_value: -5 },
        { vat_percentage: -1 },
        { vat_percentage: 101 },
        { instapay_receiver_phone: "invalid-phone!" },
        { instapay_receiver_phone: "12345" },
      ]) {
        const res = await jsonReq(baseUrl, "PATCH", "/settings", {
          token: fixtures.adminToken,
          body: badBody,
        });
        assert.equal(res.status, 400);
      }
    });
  });

  // ==================== 2. BOOKING & PAYMENT INTEGRATION ====================
  describe("2. Integration with Bookings & Payments", () => {
    it("Booking uses percentage service fee and VAT on subtotal + service fee", async () => {
      await jsonReq(baseUrl, "PATCH", "/settings", {
        token: fixtures.adminToken,
        body: {
          service_fee_type: "percentage",
          service_fee_value: 20,
          vat_percentage: 10,
          currency: "EGP",
        },
      });

      const res = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.clientToken,
        body: {
          space_id: fixtures.space._id.toString(),
          start_date: addDaysIso(5),
          end_date: addDaysIso(8), // 3 days -> subtotal 3000
        },
      });

      assert.equal(res.status, 201);
      const p = res.data.data.pricing;
      assert.equal(p.subtotal, 3000);
      assert.equal(p.serviceFee, 600); // 20% of 3000
      assert.equal(p.vatPercentage, 10);
      assert.equal(p.vatAmount, 360); // 10% of (3000 + 600)
      assert.equal(p.total, 3960);
      assert.equal(p.currency, "EGP");
    });

    it("Booking uses fixed service fee, custom currency, and retains snapshot after Settings change", async () => {
      await jsonReq(baseUrl, "PATCH", "/settings", {
        token: fixtures.adminToken,
        body: {
          service_fee_type: "fixed",
          service_fee_value: 500,
          vat_percentage: 15,
          currency: "USD",
        },
      });

      const bRes = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.clientToken,
        body: {
          space_id: fixtures.space._id.toString(),
          start_date: addDaysIso(10),
          end_date: addDaysIso(12), // 2 days -> subtotal 2000
        },
      });
      assert.equal(bRes.status, 201);
      const bookingId = bRes.data.data._id;
      assert.equal(bRes.data.data.pricing.subtotal, 2000);
      assert.equal(bRes.data.data.pricing.serviceFee, 500);
      assert.equal(bRes.data.data.pricing.vatAmount, 375); // 15% of 2500
      assert.equal(bRes.data.data.pricing.total, 2875);
      assert.equal(bRes.data.data.pricing.currency, "USD");

      // Approve booking
      await jsonReq(baseUrl, "PATCH", `/bookings/${bookingId}/approve`, {
        token: fixtures.adminToken,
      });

      // Admin changes Settings AFTER booking creation
      await jsonReq(baseUrl, "PATCH", "/settings", {
        token: fixtures.adminToken,
        body: {
          service_fee_type: "percentage",
          service_fee_value: 50,
          vat_percentage: 25,
          currency: "EUR",
        },
      });

      // Existing booking snapshot must remain unchanged
      const oldBooking = await Booking.findById(bookingId);
      assert.equal(oldBooking.pricing.total, 2875);
      assert.equal(oldBooking.pricing.currency, "USD");

      // Payment must use the booking's stored snapshot, NOT the updated Settings
      const form = new FormData();
      form.append(
        "receipt",
        new Blob([Buffer.from("receipt")], { type: "image/png" }),
        "receipt.png",
      );

      const payRes = await fetch(
        `${baseUrl}/payments/bookings/${bookingId}/receipt`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.clientToken}` },
          body: form,
        },
      );
      const payJson = await payRes.json();
      assert.equal(payRes.status, 201);
      assert.equal(payJson.data.amount, 2875);
      assert.equal(payJson.data.currency, "USD");
    });

    it("Rejects client-supplied pricing fields on booking creation (400)", async () => {
      const res = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.clientToken,
        body: {
          space_id: fixtures.space._id.toString(),
          start_date: addDaysIso(15),
          end_date: addDaysIso(17),
          pricing: { total: 10, currency: "EUR" },
        },
      });
      assert.equal(res.status, 400);
    });
  });
});

