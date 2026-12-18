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
import Review from "../src/modules/reviews/reviewModel.js";

const TEST_DB_NAME = "spotly_phase11_test";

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

describe("Phase 11 — Reviews Module Integration Tests", () => {
  let server;
  let baseUrl;
  let fixtures;
  let seq = 0;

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
        fullName: "Rev Admin",
        email: "rev.admin@spotly.test",
        phone: "01000000301",
        password: passwordHash,
        role: "admin",
        agreedTermsAt: new Date(),
      },
      {
        fullName: "Rev Client 1",
        email: "rev.client1@spotly.test",
        phone: "01000000302",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      },
      {
        fullName: "Rev Client 2",
        email: "rev.client2@spotly.test",
        phone: "01000000303",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      },
    ]);

    const category = await Category.create({
      name: "Kiosk",
      slug: "rev-kiosk",
      isActive: true,
    });
    const city = await City.create({
      name: "Cairo",
      slug: "rev-cairo",
      isActive: true,
    });
    const district = await District.create({
      name: "Maadi",
      slug: "rev-maadi",
      city: city._id,
      isActive: true,
    });

    const [pubSpace, draftSpace] = await Space.create([
      {
        title: "Published Review Space",
        description: "Desc",
        category: category._id,
        city: city._id,
        district: district._id,
        address: "Addr 1",
        area: 30,
        pricePerDay: 500,
        status: "published",
      },
      {
        title: "Draft Review Space",
        description: "Desc",
        category: category._id,
        city: city._id,
        district: district._id,
        address: "Addr 2",
        area: 20,
        pricePerDay: 400,
        status: "draft",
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
    };
  });

  beforeEach(async () => {
    await Review.deleteMany({});
    await Payment.deleteMany({});
    await Booking.deleteMany({});
    await Space.updateOne(
      { _id: fixtures.pubSpace._id },
      { ratingAverage: 0, reviewsCount: 0 },
    );
  });

  after(async () => {
    if (mongoose.connection.name === TEST_DB_NAME) {
      await mongoose.connection.dropDatabase();
    }
    server?.close();
    await mongoose.disconnect();
  });

  const createBookingWithPayment = async ({
    client,
    space = fixtures.pubSpace,
    bookingStatus = "completed",
    paymentStatus = "verified", // null means unpaid
  }) => {
    seq += 1;
    const booking = await Booking.create({
      bookingCode: `SPT-REV-${seq}`,
      client: client._id,
      space: space._id,
      startDate: new Date("2026-10-01T00:00:00Z"),
      endDate: new Date("2026-10-04T00:00:00Z"),
      days: 3,
      pricing: {
        dailyPrice: 500,
        subtotal: 1500,
        serviceFee: 150,
        vatPercentage: 14,
        vatAmount: 231,
        total: 1881,
        currency: "EGP",
      },
      status: bookingStatus,
    });

    if (paymentStatus !== null) {
      const payment = await Payment.create({
        booking: booking._id,
        amount: 1881,
        currency: "EGP",
        method: "instapay",
        receipt: { url: "https://example.com/r.png", publicId: `r_${seq}` },
        status: paymentStatus,
      });
      booking.payment = payment._id;
      await booking.save();
    }

    return booking;
  };

  // ==================== 1. CREATE & VALIDATION ====================
  describe("1. Review Creation & Validation", () => {
    it("Unauthenticated (401) and Admin (403) cannot create a review", async () => {
      const b = await createBookingWithPayment({ client: fixtures.client1 });

      const unauth = await jsonReq(baseUrl, "POST", "/reviews", {
        body: { booking_id: b._id.toString(), rating: 5 },
      });
      assert.equal(unauth.status, 401);

      const adminRes = await jsonReq(baseUrl, "POST", "/reviews", {
        token: fixtures.adminToken,
        body: { booking_id: b._id.toString(), rating: 5 },
      });
      assert.equal(adminRes.status, 403);
    });

    it("Client can review own completed & verified-paid booking and updates Space aggregates", async () => {
      const b = await createBookingWithPayment({ client: fixtures.client1 });

      const res = await jsonReq(baseUrl, "POST", "/reviews", {
        token: fixtures.client1Token,
        body: {
          booking_id: b._id.toString(),
          rating: 4,
          comment: "Great location!",
        },
      });

      assert.equal(res.status, 201);
      assert.equal(res.data.data.review.rating, 4);
      assert.equal(res.data.data.review.isVisible, true);

      const space = await Space.findById(fixtures.pubSpace._id);
      assert.equal(space.ratingAverage, 4);
      assert.equal(space.reviewsCount, 1);
    });

    it("Client cannot review another user's booking (403)", async () => {
      const b = await createBookingWithPayment({ client: fixtures.client1 });

      const res = await jsonReq(baseUrl, "POST", "/reviews", {
        token: fixtures.client2Token,
        body: { booking_id: b._id.toString(), rating: 5 },
      });
      assert.equal(res.status, 403);
    });

    it("Rejects pending, approved, rejected, cancelled, and unpaid/unverified bookings (400)", async () => {
      for (const status of ["pending", "approved", "rejected", "cancelled"]) {
        const b = await createBookingWithPayment({
          client: fixtures.client1,
          bookingStatus: status,
          paymentStatus: "verified",
        });
        const res = await jsonReq(baseUrl, "POST", "/reviews", {
          token: fixtures.client1Token,
          body: { booking_id: b._id.toString(), rating: 5 },
        });
        assert.equal(res.status, 400);
      }

      const unpaid = await createBookingWithPayment({
        client: fixtures.client1,
        bookingStatus: "completed",
        paymentStatus: null,
      });
      const unpaidRes = await jsonReq(baseUrl, "POST", "/reviews", {
        token: fixtures.client1Token,
        body: { booking_id: unpaid._id.toString(), rating: 5 },
      });
      assert.equal(unpaidRes.status, 400);

      const pendingPay = await createBookingWithPayment({
        client: fixtures.client1,
        bookingStatus: "completed",
        paymentStatus: "pending_verification",
      });
      const pendingPayRes = await jsonReq(baseUrl, "POST", "/reviews", {
        token: fixtures.client1Token,
        body: { booking_id: pendingPay._id.toString(), rating: 5 },
      });
      assert.equal(pendingPayRes.status, 400);
    });

    it("Rejects invalid ratings, >1000 char comments, and injected user/space/isVisible fields (400)", async () => {
      const b = await createBookingWithPayment({ client: fixtures.client1 });

      for (const invalidBody of [
        { booking_id: b._id.toString() }, // missing rating
        { booking_id: b._id.toString(), rating: 0 },
        { booking_id: b._id.toString(), rating: 6 },
        { booking_id: b._id.toString(), rating: 3.5 },
        {
          booking_id: b._id.toString(),
          rating: 5,
          comment: "a".repeat(1001),
        },
        {
          booking_id: b._id.toString(),
          rating: 5,
          user: fixtures.client2._id.toString(),
        },
        {
          booking_id: b._id.toString(),
          rating: 5,
          space: fixtures.draftSpace._id.toString(),
        },
        { booking_id: b._id.toString(), rating: 5, isVisible: false },
      ]) {
        const res = await jsonReq(baseUrl, "POST", "/reviews", {
          token: fixtures.client1Token,
          body: invalidBody,
        });
        assert.equal(res.status, 400);
      }
    });

    it("Rejects duplicate review for same booking (409) including concurrent submissions", async () => {
      const b = await createBookingWithPayment({ client: fixtures.client1 });

      const [r1, r2] = await Promise.all([
        jsonReq(baseUrl, "POST", "/reviews", {
          token: fixtures.client1Token,
          body: { booking_id: b._id.toString(), rating: 5 },
        }),
        jsonReq(baseUrl, "POST", "/reviews", {
          token: fixtures.client1Token,
          body: { booking_id: b._id.toString(), rating: 4 },
        }),
      ]);

      const statuses = [r1.status, r2.status].sort();
      assert.deepEqual(statuses, [201, 409]);

      const count = await Review.countDocuments({ booking: b._id });
      assert.equal(count, 1);

      // Sequential duplicate also returns 409
      const r3 = await jsonReq(baseUrl, "POST", "/reviews", {
        token: fixtures.client1Token,
        body: { booking_id: b._id.toString(), rating: 3 },
      });
      assert.equal(r3.status, 409);
    });
  });

  // ==================== 2. LISTING, VISIBILITY, DELETE & AGGREGATES ====================
  describe("2. Listing, Admin Visibility, Delete & Space Aggregates", () => {
    it("Client lists own reviews only; public lists visible reviews for published spaces only", async () => {
      const b1 = await createBookingWithPayment({ client: fixtures.client1 });
      const b2 = await createBookingWithPayment({ client: fixtures.client2 });
      const bDraft = await createBookingWithPayment({
        client: fixtures.client1,
        space: fixtures.draftSpace,
      });

      await jsonReq(baseUrl, "POST", "/reviews", {
        token: fixtures.client1Token,
        body: { booking_id: b1._id.toString(), rating: 5, comment: "C1" },
      });
      const r2 = await jsonReq(baseUrl, "POST", "/reviews", {
        token: fixtures.client2Token,
        body: { booking_id: b2._id.toString(), rating: 3, comment: "C2" },
      });
      await jsonReq(baseUrl, "POST", "/reviews", {
        token: fixtures.client1Token,
        body: {
          booking_id: bDraft._id.toString(),
          rating: 4,
          comment: "Draft",
        },
      });

      const myReviews = await jsonReq(baseUrl, "GET", "/reviews/my-reviews", {
        token: fixtures.client1Token,
      });
      assert.equal(myReviews.status, 200);
      assert.equal(myReviews.data.data.reviews.length, 2);

      // Hide r2 -> excluded from public & aggregates
      await jsonReq(
        baseUrl,
        "PATCH",
        `/reviews/${r2.data.data.review._id}/visibility`,
        { token: fixtures.adminToken, body: { is_visible: false } },
      );

      const pubList = await jsonReq(
        baseUrl,
        "GET",
        `/reviews/spaces/${fixtures.pubSpace._id}`,
      );
      assert.equal(pubList.status, 200);
      assert.equal(pubList.data.data.reviews.length, 1);
      assert.equal(pubList.data.data.reviews[0].comment, "C1");

      // Draft or missing space -> 404
      const draftList = await jsonReq(
        baseUrl,
        "GET",
        `/reviews/spaces/${fixtures.draftSpace._id}`,
      );
      assert.equal(draftList.status, 404);
    });

    it("Admin lists with filters/pagination, hides/restores/deletes, and Space aggregates stay accurate", async () => {
      const b1 = await createBookingWithPayment({ client: fixtures.client1 });
      const b2 = await createBookingWithPayment({ client: fixtures.client2 });

      const r1 = await jsonReq(baseUrl, "POST", "/reviews", {
        token: fixtures.client1Token,
        body: { booking_id: b1._id.toString(), rating: 5 },
      });
      const r2 = await jsonReq(baseUrl, "POST", "/reviews", {
        token: fixtures.client2Token,
        body: { booking_id: b2._id.toString(), rating: 3 },
      });

      // Average of 5 and 3 = 4, count = 2
      let space = await Space.findById(fixtures.pubSpace._id);
      assert.equal(space.ratingAverage, 4);
      assert.equal(space.reviewsCount, 2);

      // Client cannot hide or delete
      const clientHide = await jsonReq(
        baseUrl,
        "PATCH",
        `/reviews/${r2.data.data.review._id}/visibility`,
        { token: fixtures.client1Token, body: { is_visible: false } },
      );
      assert.equal(clientHide.status, 403);

      const clientDel = await jsonReq(
        baseUrl,
        "DELETE",
        `/reviews/${r2.data.data.review._id}`,
        { token: fixtures.client1Token },
      );
      assert.equal(clientDel.status, 403);

      // Admin hides r2 (rating 3) -> only r1 (rating 5) counts
      const hideRes = await jsonReq(
        baseUrl,
        "PATCH",
        `/reviews/${r2.data.data.review._id}/visibility`,
        { token: fixtures.adminToken, body: { is_visible: false } },
      );
      assert.equal(hideRes.status, 200);
      space = await Space.findById(fixtures.pubSpace._id);
      assert.equal(space.ratingAverage, 5);
      assert.equal(space.reviewsCount, 1);

      // Admin filters by is_visible=false and rating=3
      const adminFiltered = await jsonReq(
        baseUrl,
        "GET",
        `/reviews?is_visible=false&rating=3&space_id=${fixtures.pubSpace._id}`,
        { token: fixtures.adminToken },
      );
      assert.equal(adminFiltered.status, 200);
      assert.equal(adminFiltered.data.data.reviews.length, 1);

      // Admin restores r2 -> back to avg 4, count 2
      await jsonReq(
        baseUrl,
        "PATCH",
        `/reviews/${r2.data.data.review._id}/visibility`,
        { token: fixtures.adminToken, body: { is_visible: true } },
      );
      space = await Space.findById(fixtures.pubSpace._id);
      assert.equal(space.ratingAverage, 4);
      assert.equal(space.reviewsCount, 2);

      // Admin deletes r1 (rating 5) -> avg 3, count 1
      const del1 = await jsonReq(
        baseUrl,
        "DELETE",
        `/reviews/${r1.data.data.review._id}`,
        { token: fixtures.adminToken },
      );
      assert.equal(del1.status, 200);
      space = await Space.findById(fixtures.pubSpace._id);
      assert.equal(space.ratingAverage, 3);
      assert.equal(space.reviewsCount, 1);

      // Admin deletes r2 -> avg 0, count 0
      await jsonReq(
        baseUrl,
        "DELETE",
        `/reviews/${r2.data.data.review._id}`,
        { token: fixtures.adminToken },
      );
      space = await Space.findById(fixtures.pubSpace._id);
      assert.equal(space.ratingAverage, 0);
      assert.equal(space.reviewsCount, 0);
    });
  });
});

