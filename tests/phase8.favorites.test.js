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
import Favorite from "../src/modules/favorites/favoriteModel.js";

const TEST_DB_NAME = "spotly_phase8_test";

const makeToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, env.JWT_SECRET, {
    expiresIn: "1h",
  });

describe("Phase 8 — Favorites Module Integration Tests", () => {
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
        fullName: "Fav Admin",
        email: "fav.admin@spotly.test",
        phone: "01000000010",
        password: passwordHash,
        role: "admin",
        agreedTermsAt: new Date(),
      },
      {
        fullName: "Fav Client 1",
        email: "fav.client1@spotly.test",
        phone: "01000000011",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      },
      {
        fullName: "Fav Client 2",
        email: "fav.client2@spotly.test",
        phone: "01000000012",
        password: passwordHash,
        role: "client",
        agreedTermsAt: new Date(),
      },
    ]);

    const category = await Category.create({
      name: "Kiosk",
      slug: "fav-kiosk",
      isActive: true,
    });

    const city = await City.create({
      name: "Cairo",
      slug: "fav-cairo",
      isActive: true,
    });

    const district = await District.create({
      name: "Zamalek",
      slug: "fav-zamalek",
      city: city._id,
      isActive: true,
    });

    const [pub1, pub2, pub3, draftSpace, archivedSpace] = await Space.create([
      {
        title: "Published Space 1",
        description: "Great retail spot",
        category: category._id,
        city: city._id,
        district: district._id,
        address: "26th of July St",
        area: 35,
        pricePerDay: 900,
        images: [
          {
            url: "https://res.cloudinary.com/demo/cover1.png",
            publicId: "cover1",
            isCover: true,
            sortOrder: 0,
          },
        ],
        status: "published",
      },
      {
        title: "Published Space 2",
        description: "Corner booth",
        category: category._id,
        city: city._id,
        district: district._id,
        address: "Brazil St",
        area: 25,
        pricePerDay: 700,
        status: "published",
      },
      {
        title: "Published Space 3",
        description: "Pop-up store",
        category: category._id,
        city: city._id,
        district: district._id,
        address: "Gezira St",
        area: 50,
        pricePerDay: 1400,
        status: "published",
      },
      {
        title: "Draft Space",
        description: "Draft only",
        category: category._id,
        city: city._id,
        district: district._id,
        address: "Draft St",
        area: 20,
        pricePerDay: 500,
        status: "draft",
      },
      {
        title: "Archived Space",
        description: "Archived only",
        category: category._id,
        city: city._id,
        district: district._id,
        address: "Archived St",
        area: 20,
        pricePerDay: 500,
        status: "archived",
      },
    ]);

    fixtures = {
      adminToken: makeToken(admin),
      client1Token: makeToken(client1),
      client2Token: makeToken(client2),
      client1,
      client2,
      pub1,
      pub2,
      pub3,
      draftSpace,
      archivedSpace,
    };
  });

  beforeEach(async () => {
    await Favorite.deleteMany({});
    await Space.updateOne(
      { _id: fixtures.pub1._id },
      { status: "published" },
    );
  });

  after(async () => {
    if (mongoose.connection.name === TEST_DB_NAME) {
      await mongoose.connection.dropDatabase();
    }
    server?.close();
    await mongoose.disconnect();
  });

  it("1. Client successfully adds a published space to favorites (201)", async () => {
    const res = await fetch(`${baseUrl}/favorites/${fixtures.pub1._id}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${fixtures.client1Token}` },
    });
    const json = await res.json();

    assert.equal(res.status, 201);
    assert.equal(json.success, true);
    assert.equal(json.data.favorite.space_id, fixtures.pub1._id.toString());
  });

  it("2. Duplicate favorite is rejected (409)", async () => {
    await fetch(`${baseUrl}/favorites/${fixtures.pub1._id}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${fixtures.client1Token}` },
    });

    const dup = await fetch(`${baseUrl}/favorites/${fixtures.pub1._id}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${fixtures.client1Token}` },
    });
    assert.equal(dup.status, 409);
  });

  it("3. Client cannot favorite a draft space (400)", async () => {
    const res = await fetch(`${baseUrl}/favorites/${fixtures.draftSpace._id}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${fixtures.client1Token}` },
    });
    assert.equal(res.status, 400);
  });

  it("4. Client cannot favorite an archived space (400)", async () => {
    const res = await fetch(
      `${baseUrl}/favorites/${fixtures.archivedSpace._id}`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${fixtures.client1Token}` },
      },
    );
    assert.equal(res.status, 400);
  });

  it("5. Nonexistent space returns 404", async () => {
    const fakeId = new mongoose.Types.ObjectId().toString();
    const res = await fetch(`${baseUrl}/favorites/${fakeId}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${fixtures.client1Token}` },
    });
    assert.equal(res.status, 404);
  });

  it("6. Invalid Space ID returns 400 on POST and DELETE", async () => {
    const postRes = await fetch(`${baseUrl}/favorites/invalid-id`, {
      method: "POST",
      headers: { Authorization: `Bearer ${fixtures.client1Token}` },
    });
    const delRes = await fetch(`${baseUrl}/favorites/invalid-id`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${fixtures.client1Token}` },
    });
    assert.equal(postRes.status, 400);
    assert.equal(delRes.status, 400);
  });

  it("7. Unauthenticated user cannot manage favorites (401)", async () => {
    const getRes = await fetch(`${baseUrl}/favorites`);
    const postRes = await fetch(`${baseUrl}/favorites/${fixtures.pub1._id}`, {
      method: "POST",
    });
    const delRes = await fetch(`${baseUrl}/favorites/${fixtures.pub1._id}`, {
      method: "DELETE",
    });
    assert.equal(getRes.status, 401);
    assert.equal(postRes.status, 401);
    assert.equal(delRes.status, 401);
  });

  it("8. Admin cannot access client favorite endpoints (403)", async () => {
    const headers = { Authorization: `Bearer ${fixtures.adminToken}` };
    const getRes = await fetch(`${baseUrl}/favorites`, { headers });
    const postRes = await fetch(`${baseUrl}/favorites/${fixtures.pub1._id}`, {
      method: "POST",
      headers,
    });
    const delRes = await fetch(`${baseUrl}/favorites/${fixtures.pub1._id}`, {
      method: "DELETE",
      headers,
    });
    assert.equal(getRes.status, 403);
    assert.equal(postRes.status, 403);
    assert.equal(delRes.status, 403);
  });

  it("9. Client retrieves only their own favorites with populated space fields", async () => {
    await Favorite.create([
      { user: fixtures.client1._id, space: fixtures.pub1._id },
      { user: fixtures.client2._id, space: fixtures.pub2._id },
    ]);

    const res = await fetch(`${baseUrl}/favorites`, {
      headers: { Authorization: `Bearer ${fixtures.client1Token}` },
    });
    const json = await res.json();

    assert.equal(res.status, 200);
    assert.equal(json.data.favorites.length, 1);

    const favSpace = json.data.favorites[0].space;
    assert.equal(favSpace.id, fixtures.pub1._id.toString());
    assert.equal(favSpace.title, "Published Space 1");
    assert.equal(favSpace.description, "Great retail spot");
    assert.equal(favSpace.category.name, "Kiosk");
    assert.equal(favSpace.city.name, "Cairo");
    assert.equal(favSpace.district.name, "Zamalek");
    assert.equal(favSpace.address, "26th of July St");
    assert.equal(favSpace.area, 35);
    assert.equal(favSpace.price_per_day, 900);
    assert.equal(
      favSpace.cover_image,
      "https://res.cloudinary.com/demo/cover1.png",
    );
    assert.equal(favSpace.rating_average, 0);
    assert.equal(favSpace.reviews_count, 0);
  });

  it("10. Pagination works and invalid pagination params are rejected (400)", async () => {
    await Favorite.create([
      { user: fixtures.client1._id, space: fixtures.pub1._id },
      { user: fixtures.client1._id, space: fixtures.pub2._id },
      { user: fixtures.client1._id, space: fixtures.pub3._id },
    ]);

    const page2Res = await fetch(`${baseUrl}/favorites?page=2&limit=2`, {
      headers: { Authorization: `Bearer ${fixtures.client1Token}` },
    });
    const page2Json = await page2Res.json();

    assert.equal(page2Res.status, 200);
    assert.equal(page2Json.data.favorites.length, 1);
    assert.equal(page2Json.data.pagination.currentPage, 2);
    assert.equal(page2Json.data.pagination.totalItems, 3);
    assert.equal(page2Json.data.pagination.totalPages, 2);

    const badPage = await fetch(`${baseUrl}/favorites?page=0`, {
      headers: { Authorization: `Bearer ${fixtures.client1Token}` },
    });
    assert.equal(badPage.status, 400);
  });

  it("11. Archived spaces are excluded from favorites listing and pagination count", async () => {
    await Favorite.create([
      { user: fixtures.client1._id, space: fixtures.pub1._id },
      { user: fixtures.client1._id, space: fixtures.pub2._id },
    ]);

    await Space.updateOne(
      { _id: fixtures.pub1._id },
      { status: "archived" },
    );

    const res = await fetch(`${baseUrl}/favorites`, {
      headers: { Authorization: `Bearer ${fixtures.client1Token}` },
    });
    const json = await res.json();

    assert.equal(res.status, 200);
    assert.equal(json.data.favorites.length, 1);
    assert.equal(json.data.favorites[0].space.id, fixtures.pub2._id.toString());
    assert.equal(json.data.pagination.totalItems, 1);
  });

  it("12. Client successfully removes a favorite (200)", async () => {
    await Favorite.create({
      user: fixtures.client1._id,
      space: fixtures.pub1._id,
    });

    const delRes = await fetch(`${baseUrl}/favorites/${fixtures.pub1._id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${fixtures.client1Token}` },
    });
    assert.equal(delRes.status, 200);

    const count = await Favorite.countDocuments({
      user: fixtures.client1._id,
      space: fixtures.pub1._id,
    });
    assert.equal(count, 0);
  });

  it("13. Client cannot remove another user's favorite (404)", async () => {
    await Favorite.create({
      user: fixtures.client2._id,
      space: fixtures.pub1._id,
    });

    const delRes = await fetch(`${baseUrl}/favorites/${fixtures.pub1._id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${fixtures.client1Token}` },
    });
    assert.equal(delRes.status, 404);

    const stillExists = await Favorite.findOne({
      user: fixtures.client2._id,
      space: fixtures.pub1._id,
    });
    assert.ok(stillExists);
  });

  it("14. Removing a nonexistent favorite returns 404", async () => {
    const delRes = await fetch(`${baseUrl}/favorites/${fixtures.pub1._id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${fixtures.client1Token}` },
    });
    assert.equal(delRes.status, 404);
  });
});

