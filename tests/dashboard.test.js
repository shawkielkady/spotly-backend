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
import Payment from "../src/modules/payements/payementModel.js";

const TEST_DB_NAME = "spotly_dashboard_test";

const makeToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, env.JWT_SECRET, {
    expiresIn: "1h",
  });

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

const basePricing = {
  dailyPrice: 500,
  subtotal: 1500,
  serviceFee: 150,
  vatPercentage: 14,
  vatAmount: 231,
  total: 1881,
  currency: "EGP",
};

describe("Dashboard Overview Module Integration Tests", () => {
  let server;
  let baseUrl;
  let passwordHash;
  let admin;
  let adminToken;
  let category;
  let city;
  let district;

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

    passwordHash = await bcrypt.hash("Password123!", 10);

    category = await Category.create({
      name: "Kiosk",
      slug: "dash-kiosk",
      isActive: true,
    });
    city = await City.create({
      name: "Cairo",
      slug: "dash-cairo",
      isActive: true,
    });
    district = await District.create({
      name: "Maadi",
      slug: "dash-maadi",
      city: city._id,
      isActive: true,
    });
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Space.deleteMany({}),
      Booking.deleteMany({}),
      Payment.deleteMany({}),
    ]);

    admin = await User.create({
      fullName: "Dashboard Admin",
      email: "dash.admin@spotly.test",
      phone: "01000000601",
      password: passwordHash,
      role: "admin",
      agreedTermsAt: new Date(),
    });
    adminToken = makeToken(admin);
  });

  after(async () => {
    if (mongoose.connection.name === TEST_DB_NAME) {
      await mongoose.connection.dropDatabase();
    }
    await mongoose.disconnect();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  describe("Authentication & Authorization", () => {
    it("rejects unauthenticated requests with 401", async () => {
      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/overview",
      );

      assert.equal(status, 401);
      assert.equal(data.success, false);
    });

    it("rejects invalid JWT tokens with 401", async () => {
      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/overview",
        { token: "invalid.jwt.token" },
      );

      assert.equal(status, 401);
      assert.equal(data.success, false);
    });

    it("rejects non-admin (client) users with 403", async () => {
      const client = await User.create({
        fullName: "Dashboard Client",
        email: "dash.client@spotly.test",
        phone: "01000000602",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      });

      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/overview",
        { token: makeToken(client) },
      );

      assert.equal(status, 403);
      assert.equal(data.success, false);
    });

    it("rejects deactivated admin accounts with 403", async () => {
      const inactiveAdmin = await User.create({
        fullName: "Inactive Admin",
        email: "dash.inactive@spotly.test",
        phone: "01000000603",
        password: passwordHash,
        role: "admin",
        isActive: false,
        agreedTermsAt: new Date(),
      });

      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/overview",
        { token: makeToken(inactiveAdmin) },
      );

      assert.equal(status, 403);
      assert.equal(data.success, false);
    });
  });

  describe("GET /api/v1/dashboard/overview", () => {
    it("returns all zero counts when no clients, spaces, bookings, or payments exist", async () => {
      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/overview",
        { token: adminToken },
      );

      assert.equal(status, 200);
      assert.equal(data.success, true);
      assert.equal(data.statusCode, 200);
      assert.equal(data.message, "Dashboard overview retrieved successfully");
      assert.deepEqual(data.data, {
        clientsCount: 0,
        publishedSpacesCount: 0,
        pendingBookingsCount: 0,
        approvedBookingsCount: 0,
        pendingPaymentsCount: 0,
      });
    });

    it("counts only matching roles and statuses accurately across all collections", async () => {
      // Users: 1 existing admin + 1 extra admin + 3 clients => clientsCount = 3
      const [, client1] = await User.create([
        {
          fullName: "Second Admin",
          email: "dash.admin2@spotly.test",
          phone: "01000000610",
          password: passwordHash,
          role: "admin",
          agreedTermsAt: new Date(),
        },
        {
          fullName: "Client 1",
          email: "dash.c1@spotly.test",
          phone: "01000000611",
          password: passwordHash,
          role: "client",
          agreedTermsAt: new Date(),
        },
        {
          fullName: "Client 2",
          email: "dash.c2@spotly.test",
          phone: "01000000612",
          password: passwordHash,
          role: "client",
          agreedTermsAt: new Date(),
        },
        {
          fullName: "Client 3",
          email: "dash.c3@spotly.test",
          phone: "01000000613",
          password: passwordHash,
          role: "client",
          agreedTermsAt: new Date(),
        },
      ]);

      // Spaces: 2 published, 1 draft, 1 archived => publishedSpacesCount = 2
      const spaceBase = {
        description: "Test Space",
        category: category._id,
        city: city._id,
        district: district._id,
        address: "Maadi Street",
        area: 25,
        pricePerDay: 500,
      };
      const [publishedSpace] = await Space.create([
        { ...spaceBase, title: "Published 1", status: "published" },
        { ...spaceBase, title: "Published 2", status: "published" },
        { ...spaceBase, title: "Draft 1", status: "draft" },
        { ...spaceBase, title: "Archived 1", status: "archived" },
      ]);

      // Bookings: 2 pending, 3 approved, 1 rejected, 1 cancelled, 1 completed
      const bookingStatuses = [
        "pending",
        "pending",
        "approved",
        "approved",
        "approved",
        "rejected",
        "cancelled",
        "completed",
      ];
      const bookings = await Booking.create(
        bookingStatuses.map((status, idx) => ({
          bookingCode: `SPT-DASH-${idx + 1}`,
          client: client1._id,
          space: publishedSpace._id,
          startDate: new Date(`2026-12-${String(10 + idx).padStart(2, "0")}T00:00:00Z`),
          endDate: new Date(`2026-12-${String(11 + idx).padStart(2, "0")}T00:00:00Z`),
          days: 1,
          pricing: basePricing,
          status,
        })),
      );

      // Payments: 2 pending_verification, 1 verified, 1 rejected
      const paymentStatuses = [
        "pending_verification",
        "pending_verification",
        "verified",
        "rejected",
      ];
      await Payment.create(
        paymentStatuses.map((status, idx) => ({
          booking: bookings[idx]._id,
          amount: 1881,
          receipt: { url: `https://example.com/receipt-${idx + 1}.png` },
          status,
        })),
      );

      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/overview",
        { token: adminToken },
      );

      assert.equal(status, 200);
      assert.equal(data.success, true);
      assert.deepEqual(data.data, {
        clientsCount: 3,
        publishedSpacesCount: 2,
        pendingBookingsCount: 2,
        approvedBookingsCount: 3,
        pendingPaymentsCount: 2,
      });
    });

    it("reflects real-time changes when statuses are updated", async () => {
      const client = await User.create({
        fullName: "Dynamic Client",
        email: "dash.dyn@spotly.test",
        phone: "01000000620",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      });

      const space = await Space.create({
        title: "Dynamic Space",
        description: "Desc",
        category: category._id,
        city: city._id,
        district: district._id,
        address: "Addr",
        area: 20,
        pricePerDay: 400,
        status: "draft",
      });

      const booking = await Booking.create({
        bookingCode: "SPT-DASH-DYN-1",
        client: client._id,
        space: space._id,
        startDate: new Date("2026-12-20T00:00:00Z"),
        endDate: new Date("2026-12-22T00:00:00Z"),
        days: 2,
        pricing: basePricing,
        status: "pending",
      });

      const payment = await Payment.create({
        booking: booking._id,
        amount: 1881,
        receipt: { url: "https://example.com/dyn-receipt.png" },
        status: "pending_verification",
      });

      const beforeRes = await jsonReq(baseUrl, "GET", "/dashboard/overview", {
        token: adminToken,
      });
      assert.deepEqual(beforeRes.data.data, {
        clientsCount: 1,
        publishedSpacesCount: 0,
        pendingBookingsCount: 1,
        approvedBookingsCount: 0,
        pendingPaymentsCount: 1,
      });

      await Promise.all([
        Space.findByIdAndUpdate(space._id, { status: "published" }),
        Booking.findByIdAndUpdate(booking._id, { status: "approved" }),
        Payment.findByIdAndUpdate(payment._id, { status: "verified" }),
      ]);

      const afterRes = await jsonReq(baseUrl, "GET", "/dashboard/overview", {
        token: adminToken,
      });
      assert.deepEqual(afterRes.data.data, {
        clientsCount: 1,
        publishedSpacesCount: 1,
        pendingBookingsCount: 0,
        approvedBookingsCount: 1,
        pendingPaymentsCount: 0,
      });
    });
  });

  describe("GET /api/v1/dashboard/bookings-chart", () => {
    const DAY_IN_MS = 24 * 60 * 60 * 1000;

    const getUtcDayStart = (date) =>
      new Date(
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
      );

    const expectedLast7Dates = () => {
      const todayStart = getUtcDayStart(new Date());
      const startDate = new Date(todayStart.getTime() - 6 * DAY_IN_MS);
      return Array.from({ length: 7 }, (_, i) =>
        new Date(startDate.getTime() + i * DAY_IN_MS)
          .toISOString()
          .slice(0, 10),
      );
    };

    it("rejects unauthenticated requests with 401", async () => {
      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/bookings-chart",
      );

      assert.equal(status, 401);
      assert.equal(data.success, false);
    });

    it("rejects non-admin (client) users with 403", async () => {
      const client = await User.create({
        fullName: "Chart Client",
        email: "chart.client@spotly.test",
        phone: "01000000630",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      });

      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/bookings-chart",
        { token: makeToken(client) },
      );

      assert.equal(status, 403);
      assert.equal(data.success, false);
    });

    it("returns exactly 7 consecutive calendar days with count 0 when no bookings exist", async () => {
      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/bookings-chart",
        { token: adminToken },
      );

      assert.equal(status, 200);
      assert.equal(data.success, true);
      assert.equal(data.statusCode, 200);
      assert.equal(data.message, "Bookings chart retrieved successfully");
      assert.equal(data.data.length, 7);

      const expectedDates = expectedLast7Dates();
      assert.deepEqual(
        data.data,
        expectedDates.map((date) => ({ date, count: 0 })),
      );
    });

    it("aggregates bookings of all statuses chronologically and excludes bookings older than 7 days", async () => {
      const client = await User.create({
        fullName: "Chart Agg Client",
        email: "chart.agg@spotly.test",
        phone: "01000000631",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      });

      const space = await Space.create({
        title: "Chart Space",
        description: "Desc",
        category: category._id,
        city: city._id,
        district: district._id,
        address: "Addr",
        area: 25,
        pricePerDay: 500,
        status: "published",
      });

      const todayStart = getUtcDayStart(new Date());
      const startDate = new Date(todayStart.getTime() - 6 * DAY_IN_MS);

      const makeBooking = (code, status, createdAt) => ({
        bookingCode: code,
        client: client._id,
        space: space._id,
        startDate: new Date("2026-12-20T00:00:00Z"),
        endDate: new Date("2026-12-22T00:00:00Z"),
        days: 2,
        pricing: basePricing,
        status,
        createdAt,
        updatedAt: createdAt,
      });

      // Day offsets relative to startDate (0 = 6 days ago, 6 = today):
      // -1 (older than 7-day window): 1 booking -> must be excluded
      //  0 (6 days ago, exact boundary 00:00:00.000Z): 1 pending
      //  1 (5 days ago): 0 bookings
      //  2 (4 days ago): 2 bookings (approved, rejected)
      //  3 (3 days ago): 0 bookings
      //  4 (2 days ago): 1 booking (cancelled)
      //  5 (yesterday):  0 bookings
      //  6 (today):      2 bookings (completed, pending)
      await Booking.insertMany([
        makeBooking(
          "SPT-CHART-OLD",
          "approved",
          new Date(startDate.getTime() - 1),
        ),
        makeBooking(
          "SPT-CHART-D0-1",
          "pending",
          new Date(startDate.getTime()),
        ),
        makeBooking(
          "SPT-CHART-D2-1",
          "approved",
          new Date(startDate.getTime() + 2 * DAY_IN_MS + 3600 * 1000),
        ),
        makeBooking(
          "SPT-CHART-D2-2",
          "rejected",
          new Date(startDate.getTime() + 2 * DAY_IN_MS + 12 * 3600 * 1000),
        ),
        makeBooking(
          "SPT-CHART-D4-1",
          "cancelled",
          new Date(startDate.getTime() + 4 * DAY_IN_MS + 6 * 3600 * 1000),
        ),
        makeBooking(
          "SPT-CHART-D6-1",
          "completed",
          new Date(todayStart.getTime() + 1000),
        ),
        makeBooking(
          "SPT-CHART-D6-2",
          "pending",
          new Date(todayStart.getTime() + 2 * 3600 * 1000),
        ),
      ]);

      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/bookings-chart",
        { token: adminToken },
      );

      assert.equal(status, 200);
      assert.equal(data.success, true);
      assert.equal(data.data.length, 7);

      const expectedDates = expectedLast7Dates();
      const expectedCounts = [1, 0, 2, 0, 1, 0, 2];

      assert.deepEqual(
        data.data,
        expectedDates.map((date, idx) => ({
          date,
          count: expectedCounts[idx],
        })),
      );

      // Explicitly verify chronological order (oldest -> newest)
      for (let i = 1; i < data.data.length; i += 1) {
        assert.ok(data.data[i].date > data.data[i - 1].date);
      }
    });
  });

  describe("Authorization across all new Dashboard endpoints", () => {
    const endpoints = [
      "/dashboard/payments-chart",
      "/dashboard/recent-bookings",
      "/dashboard/recent-payments",
      "/dashboard/recent-spaces",
    ];

    it("rejects unauthenticated requests with 401 on all dashboard endpoints", async () => {
      for (const endpoint of endpoints) {
        const { status, data } = await jsonReq(baseUrl, "GET", endpoint);
        assert.equal(status, 401, `Expected 401 for ${endpoint}`);
        assert.equal(data.success, false);
      }
    });

    it("rejects client users with 403 on all dashboard endpoints", async () => {
      const client = await User.create({
        fullName: "Auth Check Client",
        email: "dash.authclient@spotly.test",
        phone: "01000000640",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      });
      const clientToken = makeToken(client);

      for (const endpoint of endpoints) {
        const { status, data } = await jsonReq(baseUrl, "GET", endpoint, {
          token: clientToken,
        });
        assert.equal(status, 403, `Expected 403 for ${endpoint}`);
        assert.equal(data.success, false);
      }
    });
  });

  describe("GET /api/v1/dashboard/payments-chart", () => {
    const DAY_IN_MS = 24 * 60 * 60 * 1000;

    const getUtcDayStart = (date) =>
      new Date(
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
      );

    const expectedLast7Dates = () => {
      const todayStart = getUtcDayStart(new Date());
      const startDate = new Date(todayStart.getTime() - 6 * DAY_IN_MS);
      return Array.from({ length: 7 }, (_, i) =>
        new Date(startDate.getTime() + i * DAY_IN_MS)
          .toISOString()
          .slice(0, 10),
      );
    };

    it("returns exactly 7 consecutive calendar days with count 0 when no payments exist", async () => {
      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/payments-chart",
        { token: adminToken },
      );

      assert.equal(status, 200);
      assert.equal(data.success, true);
      assert.equal(data.statusCode, 200);
      assert.equal(data.message, "Payments chart retrieved successfully");
      assert.equal(data.data.length, 7);

      const expectedDates = expectedLast7Dates();
      assert.deepEqual(
        data.data,
        expectedDates.map((date) => ({ date, count: 0 })),
      );
    });

    it("counts all payment statuses by createdAt UTC day and excludes older records", async () => {
      const client = await User.create({
        fullName: "Payments Chart Client",
        email: "paychart.client@spotly.test",
        phone: "01000000641",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      });

      const space = await Space.create({
        title: "Payments Chart Space",
        description: "Desc",
        category: category._id,
        city: city._id,
        district: district._id,
        address: "Addr",
        area: 25,
        pricePerDay: 500,
        status: "published",
      });

      const todayStart = getUtcDayStart(new Date());
      const startDate = new Date(todayStart.getTime() - 6 * DAY_IN_MS);

      const bookings = await Booking.insertMany(
        Array.from({ length: 6 }, (_, idx) => ({
          bookingCode: `SPT-PAYCHART-${idx + 1}`,
          client: client._id,
          space: space._id,
          startDate: new Date("2026-12-01T00:00:00Z"),
          endDate: new Date("2026-12-02T00:00:00Z"),
          days: 1,
          pricing: basePricing,
          status: "approved",
        })),
      );

      // Payment 0: older than 7-day window (startDate - 1ms) -> excluded
      // Payment 1: day 0 exact UTC boundary (pending_verification)
      // Payment 2: day 2 (verified, with verifiedAt set to today to verify createdAt is used)
      // Payment 3: day 2 (rejected)
      // Payment 4: day 5 (pending_verification)
      // Payment 5: day 6 today (verified)
      await Payment.insertMany([
        {
          booking: bookings[0]._id,
          amount: 1000,
          receipt: { url: "https://example.com/pc-0.png" },
          status: "verified",
          createdAt: new Date(startDate.getTime() - 1),
          updatedAt: new Date(startDate.getTime() - 1),
        },
        {
          booking: bookings[1]._id,
          amount: 1000,
          receipt: { url: "https://example.com/pc-1.png" },
          status: "pending_verification",
          createdAt: new Date(startDate.getTime()),
          updatedAt: new Date(startDate.getTime()),
        },
        {
          booking: bookings[2]._id,
          amount: 1000,
          receipt: { url: "https://example.com/pc-2.png" },
          status: "verified",
          verifiedAt: new Date(todayStart.getTime() + 3600 * 1000),
          createdAt: new Date(startDate.getTime() + 2 * DAY_IN_MS + 3600 * 1000),
          updatedAt: new Date(todayStart.getTime() + 3600 * 1000),
        },
        {
          booking: bookings[3]._id,
          amount: 1000,
          receipt: { url: "https://example.com/pc-3.png" },
          status: "rejected",
          createdAt: new Date(startDate.getTime() + 2 * DAY_IN_MS + 10 * 3600 * 1000),
          updatedAt: new Date(startDate.getTime() + 2 * DAY_IN_MS + 10 * 3600 * 1000),
        },
        {
          booking: bookings[4]._id,
          amount: 1000,
          receipt: { url: "https://example.com/pc-4.png" },
          status: "pending_verification",
          createdAt: new Date(startDate.getTime() + 5 * DAY_IN_MS + 5 * 3600 * 1000),
          updatedAt: new Date(startDate.getTime() + 5 * DAY_IN_MS + 5 * 3600 * 1000),
        },
        {
          booking: bookings[5]._id,
          amount: 1000,
          receipt: { url: "https://example.com/pc-5.png" },
          status: "verified",
          createdAt: new Date(todayStart.getTime() + 2000),
          updatedAt: new Date(todayStart.getTime() + 2000),
        },
      ]);

      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/payments-chart",
        { token: adminToken },
      );

      assert.equal(status, 200);
      assert.equal(data.success, true);
      assert.equal(data.data.length, 7);

      const expectedDates = expectedLast7Dates();
      const expectedCounts = [1, 0, 2, 0, 0, 1, 1];

      assert.deepEqual(
        data.data,
        expectedDates.map((date, idx) => ({
          date,
          count: expectedCounts[idx],
        })),
      );

      for (let i = 1; i < data.data.length; i += 1) {
        assert.ok(data.data[i].date > data.data[i - 1].date);
      }
    });
  });

  describe("GET /api/v1/dashboard/recent-bookings", () => {
    it("returns an empty array when no bookings exist", async () => {
      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/recent-bookings",
        { token: adminToken },
      );

      assert.equal(status, 200);
      assert.equal(data.success, true);
      assert.equal(data.message, "Recent bookings retrieved successfully");
      assert.deepEqual(data.data, []);
    });

    it("returns at most 5 newest bookings with populated client/space fields and no sensitive data", async () => {
      const client = await User.create({
        fullName: "Sara Mahmoud",
        email: "sara.secret@spotly.test",
        phone: "01099999999",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      });

      const space = await Space.create({
        title: "Downtown Flagship Kiosk",
        description: "Desc",
        category: category._id,
        city: city._id,
        district: district._id,
        address: "Addr",
        area: 30,
        pricePerDay: 500,
        status: "published",
      });

      const baseTime = new Date("2026-12-20T10:00:00.000Z").getTime();
      await Booking.insertMany(
        Array.from({ length: 7 }, (_, idx) => {
          const ts = new Date(baseTime + idx * 60 * 60 * 1000);
          return {
            bookingCode: `SPT-REC-${idx + 1}`,
            client: client._id,
            space: space._id,
            startDate: new Date("2026-12-25T00:00:00Z"),
            endDate: new Date("2026-12-28T00:00:00Z"),
            days: 3,
            pricing: { ...basePricing, total: 1000 + idx * 100 },
            status: idx % 2 === 0 ? "pending" : "approved",
            createdAt: ts,
            updatedAt: ts,
          };
        }),
      );

      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/recent-bookings",
        { token: adminToken },
      );

      assert.equal(status, 200);
      assert.equal(data.success, true);
      assert.equal(data.data.length, 5);

      // Newest first: SPT-REC-7 down to SPT-REC-3
      assert.deepEqual(
        data.data.map((b) => b.bookingCode),
        ["SPT-REC-7", "SPT-REC-6", "SPT-REC-5", "SPT-REC-4", "SPT-REC-3"],
      );

      const first = data.data[0];
      assert.ok(first.id);
      assert.equal(first.bookingCode, "SPT-REC-7");
      assert.equal(first.clientName, "Sara Mahmoud");
      assert.equal(first.spaceTitle, "Downtown Flagship Kiosk");
      assert.equal(first.startDate, "2026-12-25T00:00:00.000Z");
      assert.equal(first.endDate, "2026-12-28T00:00:00.000Z");
      assert.equal(first.totalAmount, 1600);
      assert.equal(first.currency, "EGP");
      assert.equal(first.status, "pending");
      assert.ok(first.createdAt);

      // Verify exact allowed keys and no sensitive fields leaked
      assert.deepEqual(Object.keys(first).sort(), [
        "bookingCode",
        "clientName",
        "createdAt",
        "currency",
        "endDate",
        "id",
        "spaceTitle",
        "startDate",
        "status",
        "totalAmount",
      ]);
      const serialized = JSON.stringify(data.data);
      assert.ok(!serialized.includes("sara.secret@spotly.test"));
      assert.ok(!serialized.includes("01099999999"));
      assert.ok(!serialized.includes(passwordHash));
    });
  });

  describe("GET /api/v1/dashboard/recent-payments", () => {
    it("returns an empty array when no payments exist", async () => {
      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/recent-payments",
        { token: adminToken },
      );

      assert.equal(status, 200);
      assert.equal(data.success, true);
      assert.equal(data.message, "Recent payments retrieved successfully");
      assert.deepEqual(data.data, []);
    });

    it("returns at most 5 newest payments with populated booking/client info and no sensitive fields", async () => {
      const client = await User.create({
        fullName: "Omar Hassan",
        email: "omar.secret@spotly.test",
        phone: "01088888888",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      });

      const space = await Space.create({
        title: "Payment Space",
        description: "Desc",
        category: category._id,
        city: city._id,
        district: district._id,
        address: "Addr",
        area: 20,
        pricePerDay: 400,
        status: "published",
      });

      const bookings = await Booking.insertMany(
        Array.from({ length: 7 }, (_, idx) => ({
          bookingCode: `SPT-PAYB-${idx + 1}`,
          client: client._id,
          space: space._id,
          startDate: new Date("2026-12-25T00:00:00Z"),
          endDate: new Date("2026-12-26T00:00:00Z"),
          days: 1,
          pricing: basePricing,
          status: "approved",
        })),
      );

      const statuses = [
        "pending_verification",
        "verified",
        "rejected",
        "pending_verification",
        "verified",
        "rejected",
        "verified",
      ];
      const baseTime = new Date("2026-12-21T10:00:00.000Z").getTime();

      await Payment.insertMany(
        bookings.map((booking, idx) => {
          const ts = new Date(baseTime + idx * 60 * 60 * 1000);
          return {
            booking: booking._id,
            amount: 500 + idx * 50,
            currency: "EGP",
            method: "instapay",
            senderName: "Private Sender",
            senderPhone: "01177777777",
            receipt: {
              url: `https://example.com/private-receipt-${idx + 1}.png`,
              publicId: `secret-public-id-${idx + 1}`,
            },
            status: statuses[idx],
            createdAt: ts,
            updatedAt: ts,
          };
        }),
      );

      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/recent-payments",
        { token: adminToken },
      );

      assert.equal(status, 200);
      assert.equal(data.success, true);
      assert.equal(data.data.length, 5);

      assert.deepEqual(
        data.data.map((p) => p.bookingCode),
        ["SPT-PAYB-7", "SPT-PAYB-6", "SPT-PAYB-5", "SPT-PAYB-4", "SPT-PAYB-3"],
      );

      const first = data.data[0];
      assert.ok(first.id);
      assert.equal(first.bookingCode, "SPT-PAYB-7");
      assert.equal(first.clientName, "Omar Hassan");
      assert.equal(first.amount, 800);
      assert.equal(first.currency, "EGP");
      assert.equal(first.method, "instapay");
      assert.equal(first.status, "verified");
      assert.ok(first.createdAt);

      assert.deepEqual(Object.keys(first).sort(), [
        "amount",
        "bookingCode",
        "clientName",
        "createdAt",
        "currency",
        "id",
        "method",
        "status",
      ]);

      const serialized = JSON.stringify(data.data);
      assert.ok(!serialized.includes("omar.secret@spotly.test"));
      assert.ok(!serialized.includes("01088888888"));
      assert.ok(!serialized.includes("01177777777"));
      assert.ok(!serialized.includes("secret-public-id"));
      assert.ok(!serialized.includes(passwordHash));
    });
  });

  describe("GET /api/v1/dashboard/recent-spaces", () => {
    it("returns an empty array when no spaces exist", async () => {
      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/recent-spaces",
        { token: adminToken },
      );

      assert.equal(status, 200);
      assert.equal(data.success, true);
      assert.equal(data.message, "Recent spaces retrieved successfully");
      assert.deepEqual(data.data, []);
    });

    it("returns at most 5 newest spaces of all statuses with category, city, and cover image", async () => {
      const baseTime = new Date("2026-12-22T10:00:00.000Z").getTime();
      const spaceConfigs = [
        { title: "Space 1", status: "published", isFeatured: false, images: [] },
        { title: "Space 2", status: "draft", isFeatured: false, images: [] },
        {
          title: "Space 3",
          status: "archived",
          isFeatured: false,
          images: [{ url: "https://example.com/fallback-only.png", isCover: false }],
        },
        {
          title: "Space 4",
          status: "draft",
          isFeatured: false,
          images: [],
        },
        {
          title: "Space 5",
          status: "published",
          isFeatured: true,
          images: [
            { url: "https://example.com/img-1.png", isCover: false },
            { url: "https://example.com/img-cover.png", isCover: true },
          ],
        },
        {
          title: "Space 6",
          status: "archived",
          isFeatured: false,
          images: [{ url: "https://example.com/s6.png", isCover: true }],
        },
        {
          title: "Space 7",
          status: "draft",
          isFeatured: true,
          images: [{ url: "https://example.com/s7-cover.png", isCover: true }],
        },
      ];

      await Space.insertMany(
        spaceConfigs.map((cfg, idx) => {
          const ts = new Date(baseTime + idx * 60 * 60 * 1000);
          return {
            title: cfg.title,
            description: "Detailed internal description",
            category: category._id,
            city: city._id,
            district: district._id,
            address: "Secret Address",
            area: 30,
            pricePerDay: 300 + idx * 100,
            status: cfg.status,
            isFeatured: cfg.isFeatured,
            images: cfg.images,
            createdAt: ts,
            updatedAt: ts,
          };
        }),
      );

      const { status, data } = await jsonReq(
        baseUrl,
        "GET",
        "/dashboard/recent-spaces",
        { token: adminToken },
      );

      assert.equal(status, 200);
      assert.equal(data.success, true);
      assert.equal(data.data.length, 5);

      // Newest first: Space 7 down to Space 3
      assert.deepEqual(
        data.data.map((s) => s.title),
        ["Space 7", "Space 6", "Space 5", "Space 4", "Space 3"],
      );

      // Includes all statuses (draft, archived, published)
      assert.deepEqual(
        data.data.map((s) => s.status),
        ["draft", "archived", "published", "draft", "archived"],
      );

      // Cover image extraction checks:
      // Space 7: explicit isCover
      assert.equal(data.data[0].coverImage, "https://example.com/s7-cover.png");
      // Space 5: picks isCover image even if not first
      assert.equal(data.data[2].coverImage, "https://example.com/img-cover.png");
      // Space 4: no images -> null
      assert.equal(data.data[3].coverImage, null);
      // Space 3: no isCover flag -> falls back to first image
      assert.equal(
        data.data[4].coverImage,
        "https://example.com/fallback-only.png",
      );

      const first = data.data[0];
      assert.ok(first.id);
      assert.equal(first.title, "Space 7");
      assert.equal(first.categoryName, "Kiosk");
      assert.equal(first.cityName, "Cairo");
      assert.equal(first.pricePerDay, 900);
      assert.equal(first.status, "draft");
      assert.equal(first.isFeatured, true);
      assert.ok(first.createdAt);

      assert.deepEqual(Object.keys(first).sort(), [
        "categoryName",
        "cityName",
        "coverImage",
        "createdAt",
        "id",
        "isFeatured",
        "pricePerDay",
        "status",
        "title",
      ]);
    });
  });
});

