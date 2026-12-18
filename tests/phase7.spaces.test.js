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

const TEST_DB_NAME = "spotly_phase7_test";

const uploadedPublicIds = [];
const deletedPublicIds = [];
let uploadCounter = 0;

const originalUploadStream = cloudinary.uploader.upload_stream;
const originalDestroy = cloudinary.uploader.destroy;

const mockCloudinary = () => {
  cloudinary.uploader.upload_stream = (options, callback) => {
    const chunks = [];
    return new Writable({
      write(chunk, encoding, next) {
        chunks.push(chunk);
        next();
      },
      final(next) {
        uploadCounter += 1;
        const publicId = `spotly/spaces/mock_img_${uploadCounter}`;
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

const buildSpaceForm = (fields = {}, files = []) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) {
      form.append(key, String(value));
    }
  }
  for (const file of files) {
    const blob = new Blob([file.buffer], { type: file.type });
    form.append("images", blob, file.name);
  }
  return form;
};

const validImageFile = (name = "photo.png") => ({
  name,
  type: "image/png",
  buffer: Buffer.from("fake-png-content"),
});

describe("Phase 7 — Spaces Module QA Suite", () => {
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
        fullName: "QA Admin",
        email: "qa.admin@spotly.test",
        phone: "01000000001",
        password: passwordHash,
        role: "admin",
        agreedTermsAt: new Date(),
      },
      {
        fullName: "QA Client",
        email: "qa.client@spotly.test",
        phone: "01000000002",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      },
    ]);

    const [cat1, cat2, inactiveCat] = await Category.create([
      { name: "Kiosk", slug: "qa-kiosk", isActive: true },
      { name: "Pop-up Store", slug: "qa-popup", isActive: true },
      { name: "Inactive Cat", slug: "qa-inactive-cat", isActive: false },
    ]);

    const [city1, city2, inactiveCity] = await City.create([
      { name: "Cairo", slug: "qa-cairo", isActive: true },
      { name: "Alexandria", slug: "qa-alex", isActive: true },
      { name: "Inactive City", slug: "qa-inactive-city", isActive: false },
    ]);

    const [dist1, dist2] = await District.create([
      { name: "Maadi", slug: "qa-maadi", city: city1._id, isActive: true },
      { name: "Smouha", slug: "qa-smouha", city: city2._id, isActive: true },
    ]);

    fixtures = {
      admin,
      client,
      adminToken: makeToken(admin),
      clientToken: makeToken(client),
      cat1,
      cat2,
      inactiveCat,
      city1,
      city2,
      inactiveCity,
      dist1,
      dist2,
    };
  });

  beforeEach(async () => {
    uploadedPublicIds.length = 0;
    deletedPublicIds.length = 0;
    await Space.deleteMany({});
  });

  after(async () => {
    restoreCloudinary();
    if (mongoose.connection.name === TEST_DB_NAME) {
      await mongoose.connection.dropDatabase();
    }
    server?.close();
    await mongoose.disconnect();
  });

  const baseSpaceFields = () => ({
    title: "Corner Retail Booth",
    description: "High foot-traffic retail booth",
    category: fixtures.cat1._id.toString(),
    city: fixtures.city1._id.toString(),
    district: fixtures.dist1._id.toString(),
    address: "Road 9, Maadi",
    area: 45,
    height: 3.5,
    price_per_day: 1200,
    min_booking_days: 3,
    amenities: JSON.stringify(["WiFi", "Electricity"]),
    longitude: 31.259,
    latitude: 29.96,
  });

  // ==================== 1. CREATE SPACE ====================
  describe("1. Create Space (POST /api/v1/spaces)", () => {
    it("Admin can create a space with images and it starts as draft", async () => {
      const form = buildSpaceForm(baseSpaceFields(), [
        validImageFile("img1.png"),
        validImageFile("img2.png"),
      ]);

      const res = await fetch(`${baseUrl}/spaces`, {
        method: "POST",
        headers: { Authorization: `Bearer ${fixtures.adminToken}` },
        body: form,
      });
      const json = await res.json();

      assert.equal(res.status, 201);
      assert.equal(json.success, true);
      assert.equal(json.data.space.status, "draft");
      assert.equal(json.data.space.images.length, 2);
      assert.equal(json.data.space.images[0].isCover, true);
      assert.equal(json.data.space.images[1].isCover, false);
      assert.equal(uploadedPublicIds.length, 2);
    });

    it("Client cannot create a space (403)", async () => {
      const res = await fetch(`${baseUrl}/spaces`, {
        method: "POST",
        headers: { Authorization: `Bearer ${fixtures.clientToken}` },
        body: buildSpaceForm(baseSpaceFields()),
      });
      assert.equal(res.status, 403);
    });

    it("Unauthenticated user cannot create a space (401)", async () => {
      const res = await fetch(`${baseUrl}/spaces`, {
        method: "POST",
        body: buildSpaceForm(baseSpaceFields()),
      });
      assert.equal(res.status, 401);
    });

    it("Rejects missing required fields (400)", async () => {
      const res = await fetch(`${baseUrl}/spaces`, {
        method: "POST",
        headers: { Authorization: `Bearer ${fixtures.adminToken}` },
        body: buildSpaceForm({ title: "Incomplete" }),
      });
      assert.equal(res.status, 400);
    });

    it("Rejects invalid/inactive category, city, or district", async () => {
      const badCat = await fetch(`${baseUrl}/spaces`, {
        method: "POST",
        headers: { Authorization: `Bearer ${fixtures.adminToken}` },
        body: buildSpaceForm({
          ...baseSpaceFields(),
          category: fixtures.inactiveCat._id.toString(),
        }),
      });
      assert.equal(badCat.status, 400);

      const badCity = await fetch(`${baseUrl}/spaces`, {
        method: "POST",
        headers: { Authorization: `Bearer ${fixtures.adminToken}` },
        body: buildSpaceForm({
          ...baseSpaceFields(),
          city: fixtures.inactiveCity._id.toString(),
        }),
      });
      assert.equal(badCity.status, 400);
    });

    it("Rejects district that does not belong to the selected city", async () => {
      const res = await fetch(`${baseUrl}/spaces`, {
        method: "POST",
        headers: { Authorization: `Bearer ${fixtures.adminToken}` },
        body: buildSpaceForm({
          ...baseSpaceFields(),
          city: fixtures.city1._id.toString(),
          district: fixtures.dist2._id.toString(),
        }),
      });
      assert.equal(res.status, 400);
    });

    it("Rejects unsupported file MIME types (400)", async () => {
      const form = buildSpaceForm(baseSpaceFields(), [
        { name: "doc.txt", type: "text/plain", buffer: Buffer.from("hello") },
      ]);
      const res = await fetch(`${baseUrl}/spaces`, {
        method: "POST",
        headers: { Authorization: `Bearer ${fixtures.adminToken}` },
        body: form,
      });
      assert.equal(res.status, 400);
    });

    it("Rejects file larger than 5MB (400)", async () => {
      const oversized = {
        name: "huge.png",
        type: "image/png",
        buffer: Buffer.alloc(5 * 1024 * 1024 + 10),
      };
      const form = buildSpaceForm(baseSpaceFields(), [oversized]);
      const res = await fetch(`${baseUrl}/spaces`, {
        method: "POST",
        headers: { Authorization: `Bearer ${fixtures.adminToken}` },
        body: form,
      });
      assert.equal(res.status, 400);
    });

    it("Rejects more than 10 images (400)", async () => {
      const elevenFiles = Array.from({ length: 11 }, (_, i) =>
        validImageFile(`img_${i}.png`),
      );
      const form = buildSpaceForm(baseSpaceFields(), elevenFiles);
      const res = await fetch(`${baseUrl}/spaces`, {
        method: "POST",
        headers: { Authorization: `Bearer ${fixtures.adminToken}` },
        body: form,
      });
      assert.equal(res.status, 400);
    });

    it("Cleans up uploaded Cloudinary images if Space.create fails", async () => {
      const originalCreate = Space.create.bind(Space);
      Space.create = async () => {
        throw new Error("Simulated DB failure");
      };

      try {
        const form = buildSpaceForm(baseSpaceFields(), [
          validImageFile("fail1.png"),
          validImageFile("fail2.png"),
        ]);
        const res = await fetch(`${baseUrl}/spaces`, {
          method: "POST",
          headers: { Authorization: `Bearer ${fixtures.adminToken}` },
          body: form,
        });

        assert.equal(res.status, 500);
        assert.equal(uploadedPublicIds.length, 2);
        assert.deepEqual(deletedPublicIds, uploadedPublicIds);
      } finally {
        Space.create = originalCreate;
      }
    });
  });

  // ==================== 2. UPDATE SPACE ====================
  describe("2. Update Space (PATCH /api/v1/spaces/:id)", () => {
    it("Admin can partially update fields while preserving unspecified fields", async () => {
      const space = await Space.create({
        title: "Original Title",
        description: "Original Description",
        category: fixtures.cat1._id,
        city: fixtures.city1._id,
        district: fixtures.dist1._id,
        address: "Original Address",
        area: 50,
        pricePerDay: 1000,
        images: [
          {
            url: "https://res.cloudinary.com/demo/old.png",
            publicId: "old_1",
            isCover: true,
            sortOrder: 0,
          },
        ],
      });

      const res = await fetch(`${baseUrl}/spaces/${space._id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${fixtures.adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "Updated Title", price_per_day: 1500 }),
      });
      const json = await res.json();

      assert.equal(res.status, 200);
      assert.equal(json.data.space.title, "Updated Title");
      assert.equal(json.data.space.price_per_day, 1500);
      assert.equal(json.data.space.description, "Original Description");
      assert.equal(json.data.space.address, "Original Address");
      assert.equal(json.data.space.images.length, 1);
    });

    it("Rejects invalid Space ID (400) and nonexistent Space (404)", async () => {
      const invalidRes = await fetch(`${baseUrl}/spaces/not-an-id`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${fixtures.adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "X" }),
      });
      assert.equal(invalidRes.status, 400);

      const fakeId = new mongoose.Types.ObjectId().toString();
      const notFoundRes = await fetch(`${baseUrl}/spaces/${fakeId}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${fixtures.adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "X" }),
      });
      assert.equal(notFoundRes.status, 404);
    });

    it("Rejects invalid category/city/district relationships on update (400)", async () => {
      const space = await Space.create({
        title: "Rel Test",
        description: "Desc",
        category: fixtures.cat1._id,
        city: fixtures.city1._id,
        district: fixtures.dist1._id,
        address: "Addr",
        area: 40,
        pricePerDay: 900,
      });

      const res = await fetch(`${baseUrl}/spaces/${space._id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${fixtures.adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ district: fixtures.dist2._id.toString() }),
      });
      assert.equal(res.status, 400);
    });

    it("Appends new images while keeping existing images intact", async () => {
      const space = await Space.create({
        title: "Image Append",
        description: "Desc",
        category: fixtures.cat1._id,
        city: fixtures.city1._id,
        district: fixtures.dist1._id,
        address: "Addr",
        area: 40,
        pricePerDay: 900,
        images: [
          {
            url: "https://res.cloudinary.com/demo/existing.png",
            publicId: "existing_1",
            isCover: true,
            sortOrder: 0,
          },
        ],
      });

      const form = buildSpaceForm(
        { title: "With New Image" },
        [validImageFile("added.png")],
      );

      const res = await fetch(`${baseUrl}/spaces/${space._id}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${fixtures.adminToken}` },
        body: form,
      });
      const json = await res.json();

      assert.equal(res.status, 200);
      assert.equal(json.data.space.images.length, 2);
      assert.equal(json.data.space.images[0].publicId, "existing_1");
      assert.equal(json.data.space.images[0].isCover, true);
      assert.equal(json.data.space.images[1].isCover, false);
    });

    it("Cleans up newly uploaded Cloudinary images if update save fails", async () => {
      const space = await Space.create({
        title: "Save Fail",
        description: "Desc",
        category: fixtures.cat1._id,
        city: fixtures.city1._id,
        district: fixtures.dist1._id,
        address: "Addr",
        area: 40,
        pricePerDay: 900,
      });

      const originalSave = Space.prototype.save;
      Space.prototype.save = async function () {
        throw new Error("Simulated save failure");
      };

      try {
        const form = buildSpaceForm(
          { title: "Trigger Fail" },
          [validImageFile("new_fail.png")],
        );
        const res = await fetch(`${baseUrl}/spaces/${space._id}`, {
          method: "PATCH",
          headers: { Authorization: `Bearer ${fixtures.adminToken}` },
          body: form,
        });

        assert.equal(res.status, 500);
        assert.equal(uploadedPublicIds.length, 1);
        assert.deepEqual(deletedPublicIds, uploadedPublicIds);
      } finally {
        Space.prototype.save = originalSave;
      }
    });
  });

  // ==================== 3. SPACE STATUS MANAGEMENT ====================
  describe("3. Space Status Management (PATCH /api/v1/spaces/:id/status)", () => {
    it("Admin can publish, archive, and return a space to draft", async () => {
      const space = await Space.create({
        title: "Status Space",
        description: "Desc",
        category: fixtures.cat1._id,
        city: fixtures.city1._id,
        district: fixtures.dist1._id,
        address: "Addr",
        area: 30,
        pricePerDay: 500,
      });

      for (const status of ["published", "archived", "draft"]) {
        const res = await fetch(`${baseUrl}/spaces/${space._id}/status`, {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${fixtures.adminToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ status }),
        });
        const json = await res.json();
        assert.equal(res.status, 200);
        assert.equal(json.data.space.status, status);
      }
    });

    it("Client cannot change status (403)", async () => {
      const space = await Space.create({
        title: "Client Status",
        description: "Desc",
        category: fixtures.cat1._id,
        city: fixtures.city1._id,
        district: fixtures.dist1._id,
        address: "Addr",
        area: 30,
        pricePerDay: 500,
      });

      const res = await fetch(`${baseUrl}/spaces/${space._id}/status`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${fixtures.clientToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "published" }),
      });
      assert.equal(res.status, 403);
    });

    it("Rejects invalid status (400) and nonexistent space (404)", async () => {
      const space = await Space.create({
        title: "Invalid Status",
        description: "Desc",
        category: fixtures.cat1._id,
        city: fixtures.city1._id,
        district: fixtures.dist1._id,
        address: "Addr",
        area: 30,
        pricePerDay: 500,
      });

      const badStatus = await fetch(`${baseUrl}/spaces/${space._id}/status`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${fixtures.adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "deleted" }),
      });
      assert.equal(badStatus.status, 400);

      const fakeId = new mongoose.Types.ObjectId().toString();
      const notFound = await fetch(`${baseUrl}/spaces/${fakeId}/status`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${fixtures.adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "published" }),
      });
      assert.equal(notFound.status, 404);
    });
  });

  // ==================== 4. PUBLIC SPACES LISTING ====================
  describe("4. Public Spaces Listing (GET /api/v1/spaces)", () => {
    beforeEach(async () => {
      await Space.create([
        {
          title: "Alpha Kiosk",
          description: "Mall kiosk",
          category: fixtures.cat1._id,
          city: fixtures.city1._id,
          district: fixtures.dist1._id,
          address: "Maadi Grand Mall",
          area: 20,
          pricePerDay: 500,
          status: "published",
          createdAt: new Date("2026-01-01"),
        },
        {
          title: "Beta Pop-up",
          description: "Beachfront store",
          category: fixtures.cat2._id,
          city: fixtures.city2._id,
          district: fixtures.dist2._id,
          address: "Smouha Club",
          area: 80,
          pricePerDay: 2000,
          status: "published",
          createdAt: new Date("2026-01-02"),
        },
        {
          title: "Gamma Booth",
          description: "Metro station",
          category: fixtures.cat1._id,
          city: fixtures.city1._id,
          district: fixtures.dist1._id,
          address: "Maadi Station",
          area: 15,
          pricePerDay: 1200,
          status: "published",
          createdAt: new Date("2026-01-03"),
        },
        {
          title: "Hidden Draft",
          description: "Not published",
          category: fixtures.cat1._id,
          city: fixtures.city1._id,
          district: fixtures.dist1._id,
          address: "Secret",
          area: 25,
          pricePerDay: 800,
          status: "draft",
        },
        {
          title: "Hidden Archived",
          description: "Archived",
          category: fixtures.cat1._id,
          city: fixtures.city1._id,
          district: fixtures.dist1._id,
          address: "Old",
          area: 25,
          pricePerDay: 800,
          status: "archived",
        },
      ]);
    });

    it("Returns only published spaces without authentication", async () => {
      const res = await fetch(`${baseUrl}/spaces`);
      const json = await res.json();

      assert.equal(res.status, 200);
      assert.equal(json.data.spaces.length, 3);
      assert.ok(json.data.spaces.every((s) => s.status === "published"));
    });

    it("Supports pagination (page & limit)", async () => {
      const res = await fetch(`${baseUrl}/spaces?page=2&limit=2`);
      const json = await res.json();

      assert.equal(res.status, 200);
      assert.equal(json.data.spaces.length, 1);
      assert.equal(json.data.pagination.currentPage, 2);
      assert.equal(json.data.pagination.totalItems, 3);
      assert.equal(json.data.pagination.totalPages, 2);
    });

    it("Supports search, category, city, district, and price range filters", async () => {
      const searchRes = await (
        await fetch(`${baseUrl}/spaces?search=Beachfront`)
      ).json();
      assert.equal(searchRes.data.spaces.length, 1);
      assert.equal(searchRes.data.spaces[0].title, "Beta Pop-up");

      const catRes = await (
        await fetch(`${baseUrl}/spaces?category=${fixtures.cat2._id}`)
      ).json();
      assert.equal(catRes.data.spaces.length, 1);

      const cityDistRes = await (
        await fetch(
          `${baseUrl}/spaces?city=${fixtures.city1._id}&district=${fixtures.dist1._id}`,
        )
      ).json();
      assert.equal(cityDistRes.data.spaces.length, 2);

      const priceRes = await (
        await fetch(`${baseUrl}/spaces?min_price=1000&max_price=1500`)
      ).json();
      assert.equal(priceRes.data.spaces.length, 1);
      assert.equal(priceRes.data.spaces[0].title, "Gamma Booth");
    });

    it("Supports sorting: newest, price_asc, price_desc", async () => {
      const newest = await (
        await fetch(`${baseUrl}/spaces?sort_by=newest`)
      ).json();
      assert.equal(newest.data.spaces[0].title, "Gamma Booth");

      const asc = await (
        await fetch(`${baseUrl}/spaces?sort_by=price_asc`)
      ).json();
      assert.deepEqual(
        asc.data.spaces.map((s) => s.price_per_day),
        [500, 1200, 2000],
      );

      const desc = await (
        await fetch(`${baseUrl}/spaces?sort_by=price_desc`)
      ).json();
      assert.deepEqual(
        desc.data.spaces.map((s) => s.price_per_day),
        [2000, 1200, 500],
      );
    });

    it("Rejects invalid query parameters (400)", async () => {
      const badRange = await fetch(
        `${baseUrl}/spaces?min_price=2000&max_price=500`,
      );
      assert.equal(badRange.status, 400);

      const unknownParam = await fetch(`${baseUrl}/spaces?status=draft`);
      assert.equal(unknownParam.status, 400);
    });
  });

  // ==================== 5. SPACE DETAILS ====================
  describe("5. Space Details (GET /api/v1/spaces/:id)", () => {
    it("Public can view published space, but not draft or archived (404)", async () => {
      const [published, draft, archived] = await Space.create([
        {
          title: "Pub Space",
          description: "Desc",
          category: fixtures.cat1._id,
          city: fixtures.city1._id,
          district: fixtures.dist1._id,
          address: "Addr",
          area: 20,
          pricePerDay: 400,
          status: "published",
        },
        {
          title: "Draft Space",
          description: "Desc",
          category: fixtures.cat1._id,
          city: fixtures.city1._id,
          district: fixtures.dist1._id,
          address: "Addr",
          area: 20,
          pricePerDay: 400,
          status: "draft",
        },
        {
          title: "Archived Space",
          description: "Desc",
          category: fixtures.cat1._id,
          city: fixtures.city1._id,
          district: fixtures.dist1._id,
          address: "Addr",
          area: 20,
          pricePerDay: 400,
          status: "archived",
        },
      ]);

      const pubRes = await fetch(`${baseUrl}/spaces/${published._id}`);
      assert.equal(pubRes.status, 200);

      const draftPublic = await fetch(`${baseUrl}/spaces/${draft._id}`);
      assert.equal(draftPublic.status, 404);

      const archPublic = await fetch(`${baseUrl}/spaces/${archived._id}`);
      assert.equal(archPublic.status, 404);

      // Admin can access all statuses
      const draftAdmin = await fetch(`${baseUrl}/spaces/${draft._id}`, {
        headers: { Authorization: `Bearer ${fixtures.adminToken}` },
      });
      assert.equal(draftAdmin.status, 200);

      const archAdmin = await fetch(`${baseUrl}/spaces/${archived._id}`, {
        headers: { Authorization: `Bearer ${fixtures.adminToken}` },
      });
      assert.equal(archAdmin.status, 200);
    });

    it("Rejects invalid ID (400) and nonexistent space (404)", async () => {
      const badId = await fetch(`${baseUrl}/spaces/invalid-id`);
      assert.equal(badId.status, 400);

      const fakeId = new mongoose.Types.ObjectId().toString();
      const missing = await fetch(`${baseUrl}/spaces/${fakeId}`);
      assert.equal(missing.status, 404);
    });
  });

  // ==================== 6. FEATURED SPACES ====================
  describe("6. Featured Spaces (GET /api/v1/spaces/featured & PATCH /api/v1/spaces/:id/featured)", () => {
    it("Public featured endpoint returns only published featured spaces (excludes draft, archived, and unfeatured)", async () => {
      await Space.create([
        {
          title: "Featured Pub 1",
          description: "Desc",
          category: fixtures.cat1._id,
          city: fixtures.city1._id,
          district: fixtures.dist1._id,
          address: "Addr 1",
          area: 25,
          pricePerDay: 500,
          status: "published",
          isFeatured: true,
        },
        {
          title: "Unfeatured Pub",
          description: "Desc",
          category: fixtures.cat1._id,
          city: fixtures.city1._id,
          district: fixtures.dist1._id,
          address: "Addr 2",
          area: 25,
          pricePerDay: 500,
          status: "published",
          isFeatured: false,
        },
        {
          title: "Featured Draft",
          description: "Desc",
          category: fixtures.cat1._id,
          city: fixtures.city1._id,
          district: fixtures.dist1._id,
          address: "Addr 3",
          area: 25,
          pricePerDay: 500,
          status: "draft",
          isFeatured: true,
        },
        {
          title: "Featured Archived",
          description: "Desc",
          category: fixtures.cat1._id,
          city: fixtures.city1._id,
          district: fixtures.dist1._id,
          address: "Addr 4",
          area: 25,
          pricePerDay: 500,
          status: "archived",
          isFeatured: true,
        },
      ]);

      const res = await fetch(`${baseUrl}/spaces/featured`);
      const json = await res.json();

      assert.equal(res.status, 200);
      assert.equal(json.data.spaces.length, 1);
      assert.equal(json.data.spaces[0].title, "Featured Pub 1");
      assert.equal(json.data.spaces[0].is_featured, true);
      assert.ok(json.data.pagination);
    });

    it("Admin can feature and unfeature a published space, and status changes hide/restore it automatically", async () => {
      const space = await Space.create({
        title: "Toggle Featured",
        description: "Desc",
        category: fixtures.cat1._id,
        city: fixtures.city1._id,
        district: fixtures.dist1._id,
        address: "Addr",
        area: 25,
        pricePerDay: 500,
        status: "published",
        isFeatured: false,
      });

      const featRes = await fetch(`${baseUrl}/spaces/${space._id}/featured`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${fixtures.adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ is_featured: true }),
      });
      const featJson = await featRes.json();
      assert.equal(featRes.status, 200);
      assert.equal(featJson.data.space.is_featured, true);

      // Moving featured space to draft hides it from /spaces/featured
      await fetch(`${baseUrl}/spaces/${space._id}/status`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${fixtures.adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "draft" }),
      });
      let list = await (await fetch(`${baseUrl}/spaces/featured`)).json();
      assert.equal(list.data.spaces.length, 0);

      // Republishing restores it if isFeatured remained true
      await fetch(`${baseUrl}/spaces/${space._id}/status`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${fixtures.adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "published" }),
      });
      list = await (await fetch(`${baseUrl}/spaces/featured`)).json();
      assert.equal(list.data.spaces.length, 1);

      // Admin unfeatures it
      const unfeatRes = await fetch(`${baseUrl}/spaces/${space._id}/featured`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${fixtures.adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ is_featured: false }),
      });
      const unfeatJson = await unfeatRes.json();
      assert.equal(unfeatRes.status, 200);
      assert.equal(unfeatJson.data.space.is_featured, false);

      list = await (await fetch(`${baseUrl}/spaces/featured`)).json();
      assert.equal(list.data.spaces.length, 0);
    });

    it("Enforces auth (401), admin role (403), published-only featuring (400), and invalid/missing IDs", async () => {
      const draftSpace = await Space.create({
        title: "Draft Space",
        description: "Desc",
        category: fixtures.cat1._id,
        city: fixtures.city1._id,
        district: fixtures.dist1._id,
        address: "Addr",
        area: 25,
        pricePerDay: 500,
        status: "draft",
      });

      const unauth = await fetch(
        `${baseUrl}/spaces/${draftSpace._id}/featured`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_featured: true }),
        },
      );
      assert.equal(unauth.status, 401);

      const clientRes = await fetch(
        `${baseUrl}/spaces/${draftSpace._id}/featured`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${fixtures.clientToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ is_featured: true }),
        },
      );
      assert.equal(clientRes.status, 403);

      const draftFeature = await fetch(
        `${baseUrl}/spaces/${draftSpace._id}/featured`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${fixtures.adminToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ is_featured: true }),
        },
      );
      assert.equal(draftFeature.status, 400);

      const badId = await fetch(`${baseUrl}/spaces/invalid-id/featured`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${fixtures.adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ is_featured: true }),
      });
      assert.equal(badId.status, 400);

      const fakeId = new mongoose.Types.ObjectId().toString();
      const missing = await fetch(`${baseUrl}/spaces/${fakeId}/featured`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${fixtures.adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ is_featured: true }),
      });
      assert.equal(missing.status, 404);
    });

    it("Rejects injecting isFeatured / is_featured through normal create or update endpoints (400)", async () => {
      const createInject = await fetch(`${baseUrl}/spaces`, {
        method: "POST",
        headers: { Authorization: `Bearer ${fixtures.adminToken}` },
        body: buildSpaceForm({ ...baseSpaceFields(), is_featured: true }),
      });
      assert.equal(createInject.status, 400);

      const space = await Space.create({
        title: "Normal Space",
        description: "Desc",
        category: fixtures.cat1._id,
        city: fixtures.city1._id,
        district: fixtures.dist1._id,
        address: "Addr",
        area: 25,
        pricePerDay: 500,
        status: "published",
      });

      const updateInject = await fetch(`${baseUrl}/spaces/${space._id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${fixtures.adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ isFeatured: true }),
      });
      assert.equal(updateInject.status, 400);
    });
  });
});

