import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import dns from "node:dns";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

import app from "../src/app.js";
import { env } from "../src/config/env.js";
import User from "../src/modules/users/userModel.js";
import Category from "../src/modules/categories/categoryModel.js";
import City from "../src/modules/locations/cityModel.js";
import District from "../src/modules/locations/districtModel.js";
import Space from "../src/modules/spaces/spaceModel.js";
import Booking from "../src/modules/bookings/bookingModel.js";

const TEST_DB_NAME = "spotly_phase9_test";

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

describe("Phase 9 — Bookings Module Audit & Integration Tests", () => {
  let server;
  let baseUrl;
  let fixtures;

  before(async () => {
    if (env.NODE_ENV === "development") {
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
    }

    await mongoose.connect(env.MONGODB_URI, { dbName: TEST_DB_NAME });
    assert.equal(mongoose.connection.name, TEST_DB_NAME);

    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api/v1`;

    const passwordHash = await bcrypt.hash("Password123!", 10);
    const [admin, client1, client2] = await User.create([
      {
        fullName: "Booking Admin",
        email: "bk.admin@spotly.test",
        phone: "01000000101",
        password: passwordHash,
        role: "admin",
        agreedTermsAt: new Date(),
      },
      {
        fullName: "Booking Client 1",
        email: "bk.client1@spotly.test",
        phone: "01000000102",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      },
      {
        fullName: "Booking Client 2",
        email: "bk.client2@spotly.test",
        phone: "01000000103",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      },
    ]);

    const category = await Category.create({
      name: "Booth",
      slug: "bk-booth",
      isActive: true,
    });
    const city = await City.create({
      name: "Cairo",
      slug: "bk-cairo",
      isActive: true,
    });
    const district = await District.create({
      name: "Nasr City",
      slug: "bk-nasr-city",
      city: city._id,
      isActive: true,
    });

    const [pubSpace, draftSpace, archivedSpace] = await Space.create([
      {
        title: "Published Booking Space",
        description: "Prime booth",
        category: category._id,
        city: city._id,
        district: district._id,
        address: "City Stars",
        area: 30,
        pricePerDay: 1000,
        minBookingDays: 3,
        status: "published",
      },
      {
        title: "Draft Booking Space",
        description: "Draft",
        category: category._id,
        city: city._id,
        district: district._id,
        address: "Draft Addr",
        area: 20,
        pricePerDay: 500,
        status: "draft",
      },
      {
        title: "Archived Booking Space",
        description: "Archived",
        category: category._id,
        city: city._id,
        district: district._id,
        address: "Archived Addr",
        area: 20,
        pricePerDay: 500,
        status: "archived",
      },
    ]);

    fixtures = {
      admin,
      client1,
      client2,
      adminToken: makeToken(admin),
      client1Token: makeToken(client1),
      client2Token: makeToken(client2),
      pubSpace,
      draftSpace,
      archivedSpace,
    };
  });

  beforeEach(async () => {
    await Booking.deleteMany({});
  });

  after(async () => {
    if (mongoose.connection.name === TEST_DB_NAME) {
      await mongoose.connection.dropDatabase();
    }
    server?.close();
    await mongoose.disconnect();
  });

  // ==================== 1. CREATION, VALIDATION & PRICING ====================
  describe("1. Booking Creation, Validation & Pricing", () => {
    it("Creates booking with backend-calculated days, 10% fee, 14% VAT, EGP, and pending status", async () => {
      const res = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client1Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(5),
          end_date: addDaysIso(9), // 4 days
        },
      });

      assert.equal(res.status, 201);
      assert.equal(res.data.success, true);
      const b = res.data.data;
      assert.equal(b.status, "pending");
      assert.equal(b.days, 4);
      assert.ok(b.bookingCode.startsWith("SPT-"));
      assert.equal(b.pricing.dailyPrice, 1000);
      assert.equal(b.pricing.subtotal, 4000);
      assert.equal(b.pricing.serviceFee, 400); // 10% of 4000
      assert.equal(b.pricing.vatPercentage, 14);
      assert.equal(b.pricing.vatAmount, 616); // 14% of 4400
      assert.equal(b.pricing.total, 5016);
      assert.equal(b.pricing.currency, "EGP");
    });

    it("Rejects client-supplied pricing, days, status, client, or bookingCode (400)", async () => {
      for (const extra of [
        { pricing: { total: 1 } },
        { days: 1 },
        { status: "approved" },
        { client: fixtures.client2._id.toString() },
        { bookingCode: "HACK-1" },
      ]) {
        const res = await jsonReq(baseUrl, "POST", "/bookings", {
          token: fixtures.client1Token,
          body: {
            space_id: fixtures.pubSpace._id.toString(),
            start_date: addDaysIso(5),
            end_date: addDaysIso(9),
            ...extra,
          },
        });
        assert.equal(res.status, 400);
      }
    });

    it("Rejects invalid space_id (400) and nonexistent space (404)", async () => {
      const invalid = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client1Token,
        body: {
          space_id: "not-an-id",
          start_date: addDaysIso(5),
          end_date: addDaysIso(9),
        },
      });
      assert.equal(invalid.status, 400);

      const fakeId = new mongoose.Types.ObjectId().toString();
      const missing = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client1Token,
        body: {
          space_id: fakeId,
          start_date: addDaysIso(5),
          end_date: addDaysIso(9),
        },
      });
      assert.equal(missing.status, 404);
    });

    it("Rejects booking draft and archived spaces (400)", async () => {
      const draftRes = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client1Token,
        body: {
          space_id: fixtures.draftSpace._id.toString(),
          start_date: addDaysIso(5),
          end_date: addDaysIso(9),
        },
      });
      assert.equal(draftRes.status, 400);

      const archRes = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client1Token,
        body: {
          space_id: fixtures.archivedSpace._id.toString(),
          start_date: addDaysIso(5),
          end_date: addDaysIso(9),
        },
      });
      assert.equal(archRes.status, 400);
    });

    it("Rejects past dates, invalid date ranges, and below minBookingDays (400)", async () => {
      const past = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client1Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(-2),
          end_date: addDaysIso(2),
        },
      });
      assert.equal(past.status, 400);

      const reversed = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client1Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(8),
          end_date: addDaysIso(5),
        },
      });
      assert.equal(reversed.status, 400);

      const sameUtcDay = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client1Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(5),
          end_date: addDaysIso(5).replace("T00:00:00", "T12:00:00"),
        },
      });
      assert.equal(sameUtcDay.status, 400);

      const belowMin = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client1Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(5),
          end_date: addDaysIso(7), // 2 days < minBookingDays (3)
        },
      });
      assert.equal(belowMin.status, 400);
    });
  });

  // ==================== 2. OVERLAP, APPROVAL & CONCURRENCY ====================
  describe("2. Date Overlap, Approval & Concurrency", () => {
    it("Pending bookings do NOT block other bookings; approved bookings DO block overlapping dates", async () => {
      const b1 = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client1Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(10),
          end_date: addDaysIso(15),
        },
      });
      assert.equal(b1.status, 201);

      const b2 = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client2Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(12),
          end_date: addDaysIso(17),
        },
      });
      assert.equal(b2.status, 201);

      // Admin approves b1
      const approve1 = await jsonReq(
        baseUrl,
        "PATCH",
        `/bookings/${b1.data.data._id}/approve`,
        { token: fixtures.adminToken },
      );
      assert.equal(approve1.status, 200);
      assert.equal(approve1.data.data.status, "approved");

      // New overlapping booking is rejected on create (409)
      const overlappingCreate = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client2Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(11),
          end_date: addDaysIso(14),
        },
      });
      assert.equal(overlappingCreate.status, 409);

      // Admin attempting to approve conflicting b2 is rejected (409)
      const approve2 = await jsonReq(
        baseUrl,
        "PATCH",
        `/bookings/${b2.data.data._id}/approve`,
        { token: fixtures.adminToken },
      );
      assert.equal(approve2.status, 409);
    });

    it("Allows adjacent date ranges (start-inclusive, end-exclusive)", async () => {
      const b1 = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client1Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(20),
          end_date: addDaysIso(24),
        },
      });
      await jsonReq(baseUrl, "PATCH", `/bookings/${b1.data.data._id}/approve`, {
        token: fixtures.adminToken,
      });

      // Starts on exact day b1 ends (day 24)
      const adjacent = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client2Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(24),
          end_date: addDaysIso(28),
        },
      });
      assert.equal(adjacent.status, 201);

      const approveAdj = await jsonReq(
        baseUrl,
        "PATCH",
        `/bookings/${adjacent.data.data._id}/approve`,
        { token: fixtures.adminToken },
      );
      assert.equal(approveAdj.status, 200);
    });

    it("Handles two competing concurrent approvals safely (only one succeeds, one gets 409)", async () => {
      const b1 = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client1Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(30),
          end_date: addDaysIso(35),
        },
      });
      const b2 = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client2Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(32),
          end_date: addDaysIso(37),
        },
      });

      const [res1, res2] = await Promise.all([
        jsonReq(baseUrl, "PATCH", `/bookings/${b1.data.data._id}/approve`, {
          token: fixtures.adminToken,
        }),
        jsonReq(baseUrl, "PATCH", `/bookings/${b2.data.data._id}/approve`, {
          token: fixtures.adminToken,
        }),
      ]);

      const statuses = [res1.status, res2.status].sort();
      assert.deepEqual(statuses, [200, 409]);

      const approvedCount = await Booking.countDocuments({
        _id: { $in: [b1.data.data._id, b2.data.data._id] },
        status: "approved",
      });
      assert.equal(approvedCount, 1);
    });
  });

  // ==================== 3. OWNERSHIP, LISTING, REJECT, CANCEL, COMPLETE ====================
  describe("3. Ownership, Auth, Reject, Cancel & Complete", () => {
    it("Enforces authentication (401) and role authorization (403)", async () => {
      const unauth = await jsonReq(baseUrl, "GET", "/bookings");
      assert.equal(unauth.status, 401);

      const adminCreate = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.adminToken,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(40),
          end_date: addDaysIso(44),
        },
      });
      assert.equal(adminCreate.status, 403);

      const b = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client1Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(40),
          end_date: addDaysIso(44),
        },
      });

      for (const action of ["approve", "complete"]) {
        const res = await jsonReq(
          baseUrl,
          "PATCH",
          `/bookings/${b.data.data._id}/${action}`,
          { token: fixtures.client1Token },
        );
        assert.equal(res.status, 403);
      }

      const clientReject = await jsonReq(
        baseUrl,
        "PATCH",
        `/bookings/${b.data.data._id}/reject`,
        {
          token: fixtures.client1Token,
          body: { rejection_reason: "Not allowed" },
        },
      );
      assert.equal(clientReject.status, 403);

      const adminCancel = await jsonReq(
        baseUrl,
        "PATCH",
        `/bookings/${b.data.data._id}/cancel`,
        { token: fixtures.adminToken },
      );
      assert.equal(adminCancel.status, 403);
    });

    it("Enforces client ownership, admin list/detail access, and pagination", async () => {
      const b1 = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client1Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(50),
          end_date: addDaysIso(54),
        },
      });
      const b2 = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client2Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(55),
          end_date: addDaysIso(59),
        },
      });

      const c1List = await jsonReq(baseUrl, "GET", "/bookings", {
        token: fixtures.client1Token,
      });
      assert.equal(c1List.status, 200);
      assert.equal(c1List.data.data.bookings.length, 1);
      assert.equal(c1List.data.data.bookings[0]._id, b1.data.data._id);

      const c1Steal = await jsonReq(
        baseUrl,
        "GET",
        `/bookings/${b2.data.data._id}`,
        { token: fixtures.client1Token },
      );
      assert.equal(c1Steal.status, 403);

      const adminList = await jsonReq(
        baseUrl,
        "GET",
        "/bookings?page=1&limit=1",
        { token: fixtures.adminToken },
      );
      assert.equal(adminList.status, 200);
      assert.equal(adminList.data.data.bookings.length, 1);
      assert.equal(adminList.data.data.pagination.totalItems, 2);

      const adminDetail = await jsonReq(
        baseUrl,
        "GET",
        `/bookings/${b2.data.data._id}`,
        { token: fixtures.adminToken },
      );
      assert.equal(adminDetail.status, 200);

      const badPage = await jsonReq(baseUrl, "GET", "/bookings?page=0", {
        token: fixtures.adminToken,
      });
      assert.equal(badPage.status, 400);
    });

    it("Rejects with valid reason (200) and fails without valid reason (400)", async () => {
      const b = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client1Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(60),
          end_date: addDaysIso(64),
        },
      });

      const noReason = await jsonReq(
        baseUrl,
        "PATCH",
        `/bookings/${b.data.data._id}/reject`,
        { token: fixtures.adminToken, body: {} },
      );
      assert.equal(noReason.status, 400);

      const rejected = await jsonReq(
        baseUrl,
        "PATCH",
        `/bookings/${b.data.data._id}/reject`,
        {
          token: fixtures.adminToken,
          body: { rejection_reason: "Maintenance scheduled" },
        },
      );
      assert.equal(rejected.status, 200);
      assert.equal(rejected.data.data.status, "rejected");
      assert.equal(rejected.data.data.rejectionReason, "Maintenance scheduled");
    });

    it("Enforces cancellation rules (owner only, pending/approved only)", async () => {
      const b = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client1Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(70),
          end_date: addDaysIso(74),
        },
      });

      const otherCancel = await jsonReq(
        baseUrl,
        "PATCH",
        `/bookings/${b.data.data._id}/cancel`,
        { token: fixtures.client2Token },
      );
      assert.equal(otherCancel.status, 403);

      const ownerCancel = await jsonReq(
        baseUrl,
        "PATCH",
        `/bookings/${b.data.data._id}/cancel`,
        { token: fixtures.client1Token },
      );
      assert.equal(ownerCancel.status, 200);
      assert.equal(ownerCancel.data.data.status, "cancelled");

      const repeatCancel = await jsonReq(
        baseUrl,
        "PATCH",
        `/bookings/${b.data.data._id}/cancel`,
        { token: fixtures.client1Token },
      );
      assert.equal(repeatCancel.status, 400);
    });

    it("Enforces completion only after booking endDate", async () => {
      const b = await jsonReq(baseUrl, "POST", "/bookings", {
        token: fixtures.client1Token,
        body: {
          space_id: fixtures.pubSpace._id.toString(),
          start_date: addDaysIso(80),
          end_date: addDaysIso(84),
        },
      });
      await jsonReq(baseUrl, "PATCH", `/bookings/${b.data.data._id}/approve`, {
        token: fixtures.adminToken,
      });

      const earlyComplete = await jsonReq(
        baseUrl,
        "PATCH",
        `/bookings/${b.data.data._id}/complete`,
        { token: fixtures.adminToken },
      );
      assert.equal(earlyComplete.status, 400);

      // Simulate past endDate directly in test DB
      await Booking.updateOne(
        { _id: b.data.data._id },
        {
          startDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
          endDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
        },
      );

      const validComplete = await jsonReq(
        baseUrl,
        "PATCH",
        `/bookings/${b.data.data._id}/complete`,
        { token: fixtures.adminToken },
      );
      assert.equal(validComplete.status, 200);
      assert.equal(validComplete.data.data.status, "completed");
    });
  });
});

