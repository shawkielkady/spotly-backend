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

const TEST_DB_NAME = "spotly_phase10_test";

const uploadedPublicIds = [];
const deletedPublicIds = [];
let uploadCounter = 0;

const originalUploadStream = cloudinary.uploader.upload_stream;
const originalDestroy = cloudinary.uploader.destroy;

const mockCloudinary = () => {
  cloudinary.uploader.upload_stream = (options, callback) => {
    return new Writable({
      write(chunk, encoding, next) {
        next();
      },
      final(next) {
        uploadCounter += 1;
        const publicId = `spotly/payments/mock_receipt_${uploadCounter}`;
        uploadedPublicIds.push(publicId);
        callback(null, {
          secure_url: `https://res.cloudinary.com/demo/image/upload/${publicId}.png`,
          public_id: publicId,
        });
        next();
      },
    });
  };

  cloudinary.uploader.destroy = async (publicId) => {
    deletedPublicIds.push(publicId);
    return { result: "ok" };
  };
};

const restoreCloudinary = () => {
  cloudinary.uploader.upload_stream = originalUploadStream;
  cloudinary.uploader.destroy = originalDestroy;
};

const makeToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, env.JWT_SECRET, {
    expiresIn: "1h",
  });

const buildReceiptForm = (fields = {}, file = null) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined) form.append(k, String(v));
  }
  if (file) {
    const blob = new Blob([file.buffer], { type: file.type });
    form.append("receipt", blob, file.name);
  }
  return form;
};

const validReceipt = (name = "receipt.png") => ({
  name,
  type: "image/png",
  buffer: Buffer.from("fake-receipt-png"),
});

describe("Phase 10 — Payments Module Audit & Integration Tests", () => {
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
    const [admin, client1, client2] = await User.create([
      {
        fullName: "Pay Admin",
        email: "pay.admin@spotly.test",
        phone: "01000000201",
        password: passwordHash,
        role: "admin",
        agreedTermsAt: new Date(),
      },
      {
        fullName: "Pay Client 1",
        email: "pay.client1@spotly.test",
        phone: "01000000202",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      },
      {
        fullName: "Pay Client 2",
        email: "pay.client2@spotly.test",
        phone: "01000000203",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      },
    ]);

    const category = await Category.create({
      name: "Kiosk",
      slug: "pay-kiosk",
      isActive: true,
    });
    const city = await City.create({
      name: "Cairo",
      slug: "pay-cairo",
      isActive: true,
    });
    const district = await District.create({
      name: "Maadi",
      slug: "pay-maadi",
      city: city._id,
      isActive: true,
    });
    const space = await Space.create({
      title: "Pay Space",
      description: "Desc",
      category: category._id,
      city: city._id,
      district: district._id,
      address: "Addr",
      area: 25,
      pricePerDay: 1000,
      status: "published",
    });

    fixtures = {
      admin,
      client1,
      client2,
      adminToken: makeToken(admin),
      client1Token: makeToken(client1),
      client2Token: makeToken(client2),
      space,
    };
  });

  beforeEach(async () => {
    uploadedPublicIds.length = 0;
    deletedPublicIds.length = 0;
    await Payment.deleteMany({});
    await Booking.deleteMany({});
  });

  after(async () => {
    restoreCloudinary();
    if (mongoose.connection.name === TEST_DB_NAME) {
      await mongoose.connection.dropDatabase();
    }
    server?.close();
    await mongoose.disconnect();
  });

  const createBookingRecord = async (client, status = "approved", codeSuffix = "1") =>
    Booking.create({
      bookingCode: `SPT-PAY${codeSuffix}`,
      client: client._id,
      space: fixtures.space._id,
      startDate: new Date("2026-12-15T00:00:00Z"),
      endDate: new Date("2026-12-18T00:00:00Z"),
      days: 3,
      pricing: {
        dailyPrice: 1000,
        subtotal: 3000,
        serviceFee: 300,
        vatPercentage: 14,
        vatAmount: 462,
        total: 3762,
        currency: "EGP",
      },
      status,
    });

  // ==================== 1. SUBMIT PAYMENT ====================
  describe("1. Submit Payment Receipt (POST /api/v1/payments/bookings/:bookingId/receipt)", () => {
    it("Client submits receipt for own approved booking using booking pricing snapshot", async () => {
      const booking = await createBookingRecord(fixtures.client1, "approved", "A1");

      const res = await fetch(
        `${baseUrl}/payments/bookings/${booking._id}/receipt`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.client1Token}` },
          body: buildReceiptForm(
            { sender_name: "Ahmed Ali", sender_phone: "01012345678" },
            validReceipt("instapay.png"),
          ),
        },
      );
      const json = await res.json();

      assert.equal(res.status, 201);
      assert.equal(json.data.amount, 3762);
      assert.equal(json.data.currency, "EGP");
      assert.equal(json.data.method, "instapay");
      assert.equal(json.data.status, "pending_verification");
      assert.equal(json.data.senderName, "Ahmed Ali");

      const updatedBooking = await Booking.findById(booking._id);
      assert.equal(updatedBooking.payment.toString(), json.data._id);
    });

    it("Rejects client-supplied amount, currency, status, or method (400)", async () => {
      const booking = await createBookingRecord(fixtures.client1, "approved", "A2");

      const res = await fetch(
        `${baseUrl}/payments/bookings/${booking._id}/receipt`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.client1Token}` },
          body: buildReceiptForm({ amount: 1 }, validReceipt()),
        },
      );
      assert.equal(res.status, 400);
    });

    it("Rejects missing receipt (400), invalid MIME type (400), and oversized file (400)", async () => {
      const booking = await createBookingRecord(fixtures.client1, "approved", "A3");

      const noFile = await fetch(
        `${baseUrl}/payments/bookings/${booking._id}/receipt`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.client1Token}` },
          body: buildReceiptForm({ sender_name: "Test" }),
        },
      );
      assert.equal(noFile.status, 400);

      const badMime = await fetch(
        `${baseUrl}/payments/bookings/${booking._id}/receipt`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.client1Token}` },
          body: buildReceiptForm(
            {},
            { name: "bad.txt", type: "text/plain", buffer: Buffer.from("txt") },
          ),
        },
      );
      assert.equal(badMime.status, 400);

      const bigFile = await fetch(
        `${baseUrl}/payments/bookings/${booking._id}/receipt`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.client1Token}` },
          body: buildReceiptForm(
            {},
            {
              name: "big.png",
              type: "image/png",
              buffer: Buffer.alloc(5 * 1024 * 1024 + 10),
            },
          ),
        },
      );
      assert.equal(bigFile.status, 400);
    });

    it("Enforces ownership (403), role (403 admin), auth (401), and approved booking status (400)", async () => {
      const booking = await createBookingRecord(fixtures.client1, "approved", "A4");
      const pendingBooking = await createBookingRecord(
        fixtures.client1,
        "pending",
        "P1",
      );

      const unauth = await fetch(
        `${baseUrl}/payments/bookings/${booking._id}/receipt`,
        { method: "POST" },
      );
      assert.equal(unauth.status, 401);

      const adminRes = await fetch(
        `${baseUrl}/payments/bookings/${booking._id}/receipt`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.adminToken}` },
          body: buildReceiptForm({}, validReceipt()),
        },
      );
      assert.equal(adminRes.status, 403);

      const otherClient = await fetch(
        `${baseUrl}/payments/bookings/${booking._id}/receipt`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.client2Token}` },
          body: buildReceiptForm({}, validReceipt()),
        },
      );
      assert.equal(otherClient.status, 403);

      const notApproved = await fetch(
        `${baseUrl}/payments/bookings/${pendingBooking._id}/receipt`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.client1Token}` },
          body: buildReceiptForm({}, validReceipt()),
        },
      );
      assert.equal(notApproved.status, 400);

      const fakeId = new mongoose.Types.ObjectId().toString();
      const missing = await fetch(
        `${baseUrl}/payments/bookings/${fakeId}/receipt`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.client1Token}` },
          body: buildReceiptForm({}, validReceipt()),
        },
      );
      assert.equal(missing.status, 404);
    });

    it("Blocks duplicate submission when pending_verification or verified (400)", async () => {
      const booking = await createBookingRecord(fixtures.client1, "approved", "A5");

      const first = await fetch(
        `${baseUrl}/payments/bookings/${booking._id}/receipt`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.client1Token}` },
          body: buildReceiptForm({}, validReceipt()),
        },
      );
      assert.equal(first.status, 201);
      const paymentJson = await first.json();

      const dupPending = await fetch(
        `${baseUrl}/payments/bookings/${booking._id}/receipt`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.client1Token}` },
          body: buildReceiptForm({}, validReceipt()),
        },
      );
      assert.equal(dupPending.status, 400);

      await fetch(`${baseUrl}/payments/${paymentJson.data._id}/verify`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${fixtures.adminToken}` },
      });

      const dupVerified = await fetch(
        `${baseUrl}/payments/bookings/${booking._id}/receipt`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.client1Token}` },
          body: buildReceiptForm({}, validReceipt()),
        },
      );
      assert.equal(dupVerified.status, 400);
    });

    it("Cleans up uploaded Cloudinary receipt if Payment.create fails", async () => {
      const booking = await createBookingRecord(fixtures.client1, "approved", "A6");
      const originalCreate = Payment.create.bind(Payment);
      Payment.create = async () => {
        throw new Error("Simulated DB failure");
      };

      try {
        const res = await fetch(
          `${baseUrl}/payments/bookings/${booking._id}/receipt`,
          {
            method: "POST",
            headers: { Authorization: `Bearer ${fixtures.client1Token}` },
            body: buildReceiptForm({}, validReceipt("fail.png")),
          },
        );
        assert.equal(res.status, 500);
        assert.equal(uploadedPublicIds.length, 1);
        assert.deepEqual(deletedPublicIds, uploadedPublicIds);
      } finally {
        Payment.create = originalCreate;
      }
    });
  });

  // ==================== 2. VERIFY, REJECT & RESUBMIT ====================
  describe("2. Admin Verify / Reject & Client Resubmission", () => {
    it("Admin verifies payment (200) and client cannot verify (403)", async () => {
      const booking = await createBookingRecord(fixtures.client1, "approved", "V1");
      const sub = await fetch(
        `${baseUrl}/payments/bookings/${booking._id}/receipt`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.client1Token}` },
          body: buildReceiptForm({}, validReceipt()),
        },
      );
      const { data: payment } = await sub.json();

      const clientVerify = await fetch(
        `${baseUrl}/payments/${payment._id}/verify`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${fixtures.client1Token}` },
        },
      );
      assert.equal(clientVerify.status, 403);

      const adminVerify = await fetch(
        `${baseUrl}/payments/${payment._id}/verify`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${fixtures.adminToken}` },
        },
      );
      const verifiedJson = await adminVerify.json();
      assert.equal(adminVerify.status, 200);
      assert.equal(verifiedJson.data.status, "verified");
      assert.equal(
        verifiedJson.data.verifiedBy,
        fixtures.admin._id.toString(),
      );
      assert.ok(verifiedJson.data.verifiedAt);

      // Cannot verify again
      const reVerify = await fetch(
        `${baseUrl}/payments/${payment._id}/verify`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${fixtures.adminToken}` },
        },
      );
      assert.equal(reVerify.status, 400);
    });

    it("Admin rejects with reason (200), and client can resubmit using same Payment document", async () => {
      const booking = await createBookingRecord(fixtures.client1, "approved", "R1");
      const sub1 = await fetch(
        `${baseUrl}/payments/bookings/${booking._id}/receipt`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.client1Token}` },
          body: buildReceiptForm({}, validReceipt("first.png")),
        },
      );
      const { data: payment1 } = await sub1.json();
      const firstPublicId = payment1.receipt.publicId;

      const noReason = await fetch(
        `${baseUrl}/payments/${payment1._id}/reject`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${fixtures.adminToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        },
      );
      assert.equal(noReason.status, 400);

      const rejectRes = await fetch(
        `${baseUrl}/payments/${payment1._id}/reject`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${fixtures.adminToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ rejection_reason: "Blurry screenshot" }),
        },
      );
      const rejectJson = await rejectRes.json();
      assert.equal(rejectRes.status, 200);
      assert.equal(rejectJson.data.status, "rejected");
      assert.equal(rejectJson.data.rejectionReason, "Blurry screenshot");

      // Resubmit on same booking -> reuses same Payment doc and deletes old Cloudinary receipt
      const sub2 = await fetch(
        `${baseUrl}/payments/bookings/${booking._id}/receipt`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.client1Token}` },
          body: buildReceiptForm(
            { sender_name: "Resubmitted" },
            validReceipt("clear.png"),
          ),
        },
      );
      const sub2Json = await sub2.json();
      assert.equal(sub2.status, 201);
      assert.equal(sub2Json.data._id, payment1._id);
      assert.equal(sub2Json.data.status, "pending_verification");
      assert.equal(sub2Json.data.rejectionReason, null);
      assert.ok(deletedPublicIds.includes(firstPublicId));

      const paymentCount = await Payment.countDocuments({
        booking: booking._id,
      });
      assert.equal(paymentCount, 1);
    });
  });

  // ==================== 3. LIST & DETAILS ====================
  describe("3. List & Payment Details", () => {
    it("Enforces client ownership, admin access, pagination, and validation", async () => {
      const b1 = await createBookingRecord(fixtures.client1, "approved", "L1");
      const b2 = await createBookingRecord(fixtures.client2, "approved", "L2");

      const p1 = await (
        await fetch(`${baseUrl}/payments/bookings/${b1._id}/receipt`, {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.client1Token}` },
          body: buildReceiptForm({}, validReceipt()),
        })
      ).json();
      const p2 = await (
        await fetch(`${baseUrl}/payments/bookings/${b2._id}/receipt`, {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.client2Token}` },
          body: buildReceiptForm({}, validReceipt()),
        })
      ).json();

      const c1List = await (
        await fetch(`${baseUrl}/payments`, {
          headers: { Authorization: `Bearer ${fixtures.client1Token}` },
        })
      ).json();
      assert.equal(c1List.data.payments.length, 1);
      assert.equal(c1List.data.payments[0]._id, p1.data._id);

      const c1Steal = await fetch(`${baseUrl}/payments/${p2.data._id}`, {
        headers: { Authorization: `Bearer ${fixtures.client1Token}` },
      });
      assert.equal(c1Steal.status, 403);

      const adminListRes = await fetch(`${baseUrl}/payments?page=1&limit=1`, {
        headers: { Authorization: `Bearer ${fixtures.adminToken}` },
      });
      const adminList = await adminListRes.json();
      assert.equal(adminListRes.status, 200);
      assert.equal(adminList.data.payments.length, 1);
      assert.equal(adminList.data.pagination.totalItems, 2);

      const adminDetail = await fetch(`${baseUrl}/payments/${p2.data._id}`, {
        headers: { Authorization: `Bearer ${fixtures.adminToken}` },
      });
      assert.equal(adminDetail.status, 200);

      const badId = await fetch(`${baseUrl}/payments/not-an-id`, {
        headers: { Authorization: `Bearer ${fixtures.adminToken}` },
      });
      assert.equal(badId.status, 400);
    });
  });
});

