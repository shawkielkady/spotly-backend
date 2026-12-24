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
import Complaint from "../src/modules/complaints/ComplainModel.js";

const TEST_DB_NAME = "spotly_complaints_test";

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

describe("Complaints Module Integration Tests", () => {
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
        fullName: "Comp Admin",
        email: "comp.admin@spotly.test",
        phone: "01000000501",
        password: passwordHash,
        role: "admin",
        agreedTermsAt: new Date(),
      },
      {
        fullName: "Comp Client 1",
        email: "comp.client1@spotly.test",
        phone: "01000000502",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      },
      {
        fullName: "Comp Client 2",
        email: "comp.client2@spotly.test",
        phone: "01000000503",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      },
    ]);

    const category = await Category.create({
      name: "Kiosk",
      slug: "comp-kiosk",
      isActive: true,
    });
    const city = await City.create({
      name: "Cairo",
      slug: "comp-cairo",
      isActive: true,
    });
    const district = await District.create({
      name: "Maadi",
      slug: "comp-maadi",
      city: city._id,
      isActive: true,
    });
    const space = await Space.create({
      title: "Complaint Space",
      description: "Desc",
      category: category._id,
      city: city._id,
      district: district._id,
      address: "Addr",
      area: 30,
      pricePerDay: 500,
      status: "published",
    });

    const booking1 = await Booking.create({
      bookingCode: "SPT-COMP-1",
      client: client1._id,
      space: space._id,
      startDate: new Date("2026-12-20T00:00:00Z"),
      endDate: new Date("2026-12-23T00:00:00Z"),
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
      status: "pending",
    });

    fixtures = {
      admin,
      client1,
      client2,
      adminToken: makeToken(admin),
      client1Token: makeToken(client1),
      client2Token: makeToken(client2),
      booking1,
    };
  });

  beforeEach(async () => {
    await Complaint.deleteMany({});
  });

  after(async () => {
    if (mongoose.connection.name === TEST_DB_NAME) {
      await mongoose.connection.dropDatabase();
    }
    server?.close();
    await mongoose.disconnect();
  });

  describe("1. Create Complaint (POST /api/v1/complaints)", () => {
    it("Client can create complaint without booking and adminNotes is excluded from client response", async () => {
      const res = await jsonReq(baseUrl, "POST", "/complaints", {
        token: fixtures.client1Token,
        body: {
          phone: "01012345678",
          title: "Booking inquiry issue",
          description: "Need help with my account.",
        },
      });

      assert.equal(res.status, 201);
      assert.equal(res.data.success, true);
      const c = res.data.data.complaint;
      assert.equal(c.status, "pending");
      assert.equal(c.booking, null);
      assert.equal("adminNotes" in c, false);
    });

    it("Client can create complaint linked to own booking, but not another client's or nonexistent booking", async () => {
      const ok = await jsonReq(baseUrl, "POST", "/complaints", {
        token: fixtures.client1Token,
        body: {
          phone: "01112345678",
          title: "Space booking problem",
          description: "Wrong dates shown.",
          booking: fixtures.booking1._id.toString(),
        },
      });
      assert.equal(ok.status, 201);
      assert.equal(
        ok.data.data.complaint.booking,
        fixtures.booking1._id.toString(),
      );

      const otherClient = await jsonReq(baseUrl, "POST", "/complaints", {
        token: fixtures.client2Token,
        body: {
          phone: "01212345678",
          title: "Other booking problem",
          description: "Not mine.",
          booking: fixtures.booking1._id.toString(),
        },
      });
      assert.equal(otherClient.status, 403);

      const fakeId = new mongoose.Types.ObjectId().toString();
      const missing = await jsonReq(baseUrl, "POST", "/complaints", {
        token: fixtures.client1Token,
        body: {
          phone: "01512345678",
          title: "Missing booking problem",
          description: "Does not exist.",
          booking: fakeId,
        },
      });
      assert.equal(missing.status, 404);
    });

    it("Enforces auth (401), client-only role (403 admin), and strict Zod validation (400)", async () => {
      const unauth = await jsonReq(baseUrl, "POST", "/complaints", {
        body: {
          phone: "01012345678",
          title: "Unauth test",
          description: "Test",
        },
      });
      assert.equal(unauth.status, 401);

      const adminCreate = await jsonReq(baseUrl, "POST", "/complaints", {
        token: fixtures.adminToken,
        body: {
          phone: "01012345678",
          title: "Admin test",
          description: "Test",
        },
      });
      assert.equal(adminCreate.status, 403);

      for (const badBody of [
        { phone: "12345", title: "Valid title", description: "Desc" }, // invalid phone
        { phone: "01012345678", title: "Short", description: "Desc" }, // title < 8
        { phone: "01012345678", title: "Valid title", description: "" }, // empty desc
        {
          phone: "01012345678",
          title: "Valid title",
          description: "Desc",
          status: "resolved",
        },
        {
          phone: "01012345678",
          title: "Valid title",
          description: "Desc",
          adminNotes: "hack",
        },
        {
          phone: "01012345678",
          title: "Valid title",
          description: "Desc",
          user: fixtures.client2._id.toString(),
        },
      ]) {
        const res = await jsonReq(baseUrl, "POST", "/complaints", {
          token: fixtures.client1Token,
          body: badBody,
        });
        assert.equal(res.status, 400);
      }
    });
  });

  describe("2. Listing, Details & Privacy (GET /api/v1/complaints & /:id)", () => {
    it("Client sees only own complaints (no adminNotes); other client's complaint returns 404; Admin sees all with adminNotes", async () => {
      const c1 = await Complaint.create({
        user: fixtures.client1._id,
        phone: "01012345678",
        title: "Client 1 Complaint",
        description: "Desc 1",
        status: "pending",
        adminNotes: "Internal note 1",
      });
      const c2 = await Complaint.create({
        user: fixtures.client2._id,
        phone: "01112345678",
        title: "Client 2 Complaint",
        description: "Desc 2",
        status: "resolved",
        adminNotes: "Internal note 2",
      });

      const c1List = await jsonReq(baseUrl, "GET", "/complaints", {
        token: fixtures.client1Token,
      });
      assert.equal(c1List.status, 200);
      assert.equal(c1List.data.data.complaints.length, 1);
      assert.equal(c1List.data.data.complaints[0].id, c1._id.toString());
      assert.equal("adminNotes" in c1List.data.data.complaints[0], false);

      const c1OwnDetail = await jsonReq(
        baseUrl,
        "GET",
        `/complaints/${c1._id}`,
        { token: fixtures.client1Token },
      );
      assert.equal(c1OwnDetail.status, 200);
      assert.equal("adminNotes" in c1OwnDetail.data.data.complaint, false);

      // Another client's complaint -> 404
      const c1OtherDetail = await jsonReq(
        baseUrl,
        "GET",
        `/complaints/${c2._id}`,
        { token: fixtures.client1Token },
      );
      assert.equal(c1OtherDetail.status, 404);

      // Admin sees all, can filter by status, and sees adminNotes
      const adminList = await jsonReq(
        baseUrl,
        "GET",
        "/complaints?status=resolved&page=1&limit=5",
        { token: fixtures.adminToken },
      );
      assert.equal(adminList.status, 200);
      assert.equal(adminList.data.data.complaints.length, 1);
      assert.equal(
        adminList.data.data.complaints[0].adminNotes,
        "Internal note 2",
      );

      const adminDetail = await jsonReq(
        baseUrl,
        "GET",
        `/complaints/${c1._id}`,
        { token: fixtures.adminToken },
      );
      assert.equal(adminDetail.status, 200);
      assert.equal(adminDetail.data.data.complaint.adminNotes, "Internal note 1");
    });
  });

  describe("3. Admin Update & Status Transition Rules (PATCH /api/v1/complaints/:id)", () => {
    it("Enforces allowed transitions, preserves adminNotes when omitted, and blocks clients (403)", async () => {
      const c = await Complaint.create({
        user: fixtures.client1._id,
        phone: "01012345678",
        title: "Transition Test",
        description: "Testing state machine",
        status: "pending",
      });

      const clientPatch = await jsonReq(
        baseUrl,
        "PATCH",
        `/complaints/${c._id}`,
        { token: fixtures.client1Token, body: { status: "in_progress" } },
      );
      assert.equal(clientPatch.status, 403);

      // pending -> closed is invalid (400)
      const invalidPendingToClosed = await jsonReq(
        baseUrl,
        "PATCH",
        `/complaints/${c._id}`,
        { token: fixtures.adminToken, body: { status: "closed" } },
      );
      assert.equal(invalidPendingToClosed.status, 400);

      // pending -> in_progress + set adminNotes
      const toInProgress = await jsonReq(
        baseUrl,
        "PATCH",
        `/complaints/${c._id}`,
        {
          token: fixtures.adminToken,
          body: { status: "in_progress", adminNotes: "Investigating" },
        },
      );
      assert.equal(toInProgress.status, 200);
      assert.equal(toInProgress.data.data.complaint.status, "in_progress");
      assert.equal(toInProgress.data.data.complaint.adminNotes, "Investigating");

      // Same status is allowed without overwriting existing adminNotes
      const sameStatus = await jsonReq(
        baseUrl,
        "PATCH",
        `/complaints/${c._id}`,
        { token: fixtures.adminToken, body: { status: "in_progress" } },
      );
      assert.equal(sameStatus.status, 200);
      assert.equal(sameStatus.data.data.complaint.adminNotes, "Investigating");

      // in_progress -> resolved
      const toResolved = await jsonReq(
        baseUrl,
        "PATCH",
        `/complaints/${c._id}`,
        { token: fixtures.adminToken, body: { status: "resolved" } },
      );
      assert.equal(toResolved.status, 200);
      assert.equal(toResolved.data.data.complaint.status, "resolved");

      // resolved -> in_progress (reopen)
      const reopen = await jsonReq(baseUrl, "PATCH", `/complaints/${c._id}`, {
        token: fixtures.adminToken,
        body: { status: "in_progress" },
      });
      assert.equal(reopen.status, 200);

      // in_progress -> resolved -> closed
      await jsonReq(baseUrl, "PATCH", `/complaints/${c._id}`, {
        token: fixtures.adminToken,
        body: { status: "resolved" },
      });
      const toClosed = await jsonReq(
        baseUrl,
        "PATCH",
        `/complaints/${c._id}`,
        { token: fixtures.adminToken, body: { status: "closed" } },
      );
      assert.equal(toClosed.status, 200);
      assert.equal(toClosed.data.data.complaint.status, "closed");

      // closed -> any other status is invalid (400)
      const fromClosed = await jsonReq(
        baseUrl,
        "PATCH",
        `/complaints/${c._id}`,
        { token: fixtures.adminToken, body: { status: "in_progress" } },
      );
      assert.equal(fromClosed.status, 400);

      // Disallow updating phone/title/description/user/booking
      const badField = await jsonReq(
        baseUrl,
        "PATCH",
        `/complaints/${c._id}`,
        { token: fixtures.adminToken, body: { title: "Modified Title" } },
      );
      assert.equal(badField.status, 400);
    });
  });
});

