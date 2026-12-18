import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import mongoose from "mongoose";

import app from "../src/app.js";
import { connectDB } from "../src/config/database.js";
import User from "../src/modules/users/userModel.js";
import Category from "../src/modules/categories/categoryModel.js";
import City from "../src/modules/locations/cityModel.js";
import District from "../src/modules/locations/districtModel.js";

const request = async (baseUrl, method, path, { token, body } = {}) => {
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

const runTests = async () => {
  await connectDB();

  const suffix = Date.now();
  const clientEmail = `p6.client.${suffix}@spotly.test`;
  const adminEmail = `p6.admin.${suffix}@spotly.test`;
  const password = "Password123!";
  const hashedPassword = await bcrypt.hash(password, 10);

  const [clientUser, adminUser] = await User.create([
    {
      fullName: "Phase6 Client",
      email: clientEmail,
      phone: "01012345678",
      password: hashedPassword,
      role: "client",
      agreedTermsAt: new Date(),
    },
    {
      fullName: "Phase6 Admin",
      email: adminEmail,
      phone: "01087654321",
      password: hashedPassword,
      role: "admin",
      agreedTermsAt: new Date(),
    },
  ]);

  const createdCategoryIds = [];
  const createdCityIds = [];
  const createdDistrictIds = [];

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  let passedCount = 0;
  const test = async (name, fn) => {
    await fn();
    passedCount += 1;
    console.log(`PASS: ${name}`);
  };

  try {
    const clientLogin = await request(baseUrl, "POST", "/auth/login", {
      body: { email: clientEmail, password },
    });
    const clientToken = clientLogin.data.data.token;

    const adminLogin = await request(baseUrl, "POST", "/auth/login", {
      body: { email: adminEmail, password },
    });
    const adminToken = adminLogin.data.data.token;

    // ==================== CATEGORIES ====================
    let categoryId;
    const catSlug = `pop-up-kiosk-${suffix}`;

    await test("1. Get Categories without token -> 200", async () => {
      const res = await request(baseUrl, "GET", "/categories");
      assert.equal(res.status, 200);
      assert.equal(res.data.success, true);
      assert.ok(Array.isArray(res.data.data.categories));
      assert.ok(res.data.data.pagination);
    });

    await test("3. Admin Create Category -> 201", async () => {
      const res = await request(baseUrl, "POST", "/categories", {
        token: adminToken,
        body: {
          name: "Pop-up Kiosk",
          slug: catSlug,
          description: "Small retail kiosks",
          icon: "kiosk-icon",
          sort_order: 1,
        },
      });
      assert.equal(res.status, 201);
      categoryId = res.data.data.category.id;
      createdCategoryIds.push(categoryId);
      assert.equal(res.data.data.category.slug, catSlug);
    });

    await test("2. Get Category Details -> 200", async () => {
      const res = await request(baseUrl, "GET", `/categories/${categoryId}`);
      assert.equal(res.status, 200);
      assert.equal(res.data.data.category.id, categoryId);
    });

    await test("4. Client Create Category -> 403", async () => {
      const res = await request(baseUrl, "POST", "/categories", {
        token: clientToken,
        body: { name: "Blocked", slug: `blocked-${suffix}` },
      });
      assert.equal(res.status, 403);
    });

    await test("5. Admin Update Category -> 200", async () => {
      const res = await request(baseUrl, "PATCH", `/categories/${categoryId}`, {
        token: adminToken,
        body: { name: "Updated Kiosk", sort_order: 2 },
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.data.category.name, "Updated Kiosk");
      assert.equal(res.data.data.category.sort_order, 2);
    });

    await test("6. Duplicate Category Slug -> 409", async () => {
      const res = await request(baseUrl, "POST", "/categories", {
        token: adminToken,
        body: { name: "Dup", slug: catSlug },
      });
      assert.equal(res.status, 409);
    });

    await test("7. Deactivate Category -> 200", async () => {
      const res = await request(
        baseUrl,
        "PATCH",
        `/categories/${categoryId}/deactivate`,
        { token: adminToken },
      );
      assert.equal(res.status, 200);
      assert.equal(res.data.data.category.is_active, false);
    });

    await test("8. Deactivated Category hidden from visitors -> 404", async () => {
      const detail = await request(baseUrl, "GET", `/categories/${categoryId}`);
      assert.equal(detail.status, 404);

      const list = await request(baseUrl, "GET", "/categories?limit=100");
      assert.equal(
        list.data.data.categories.some((c) => c.id === categoryId),
        false,
      );
    });

    await test("9. Activate Category -> 200", async () => {
      const res = await request(
        baseUrl,
        "PATCH",
        `/categories/${categoryId}/activate`,
        { token: adminToken },
      );
      assert.equal(res.status, 200);
      assert.equal(res.data.data.category.is_active, true);
    });

    // ==================== CITIES ====================
    let city1Id;
    let city2Id;
    const city1Slug = `cairo-${suffix}`;
    const city2Slug = `alexandria-${suffix}`;

    await test("10. Get Cities without token -> 200", async () => {
      const res = await request(baseUrl, "GET", "/cities");
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.data.data.cities));
    });

    await test("11. Admin Create City -> 201", async () => {
      const res1 = await request(baseUrl, "POST", "/cities", {
        token: adminToken,
        body: { name: "Cairo", slug: city1Slug, sort_order: 1 },
      });
      assert.equal(res1.status, 201);
      city1Id = res1.data.data.city.id;
      createdCityIds.push(city1Id);

      const res2 = await request(baseUrl, "POST", "/cities", {
        token: adminToken,
        body: { name: "Alexandria", slug: city2Slug, sort_order: 2 },
      });
      assert.equal(res2.status, 201);
      city2Id = res2.data.data.city.id;
      createdCityIds.push(city2Id);
    });

    await test("12. Client Create City -> 403", async () => {
      const res = await request(baseUrl, "POST", "/cities", {
        token: clientToken,
        body: { name: "Giza", slug: `giza-${suffix}` },
      });
      assert.equal(res.status, 403);
    });

    await test("13. Admin Update City -> 200", async () => {
      const res = await request(baseUrl, "PATCH", `/cities/${city1Id}`, {
        token: adminToken,
        body: { name: "New Cairo", sort_order: 3 },
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.data.city.name, "New Cairo");
    });

    await test("14. Duplicate City Slug -> 409", async () => {
      const res = await request(baseUrl, "POST", "/cities", {
        token: adminToken,
        body: { name: "Cairo Dup", slug: city1Slug },
      });
      assert.equal(res.status, 409);
    });

    await test("15. Deactivate City -> 200", async () => {
      const res = await request(
        baseUrl,
        "PATCH",
        `/cities/${city1Id}/deactivate`,
        { token: adminToken },
      );
      assert.equal(res.status, 200);
      assert.equal(res.data.data.city.is_active, false);
    });

    await test("16. Deactivated City hidden from visitors -> 404", async () => {
      const detail = await request(baseUrl, "GET", `/cities/${city1Id}`);
      assert.equal(detail.status, 404);

      const list = await request(baseUrl, "GET", "/cities?limit=100");
      assert.equal(
        list.data.data.cities.some((c) => c.id === city1Id),
        false,
      );
    });

    await test("17. Activate City -> 200", async () => {
      const res = await request(
        baseUrl,
        "PATCH",
        `/cities/${city1Id}/activate`,
        { token: adminToken },
      );
      assert.equal(res.status, 200);
      assert.equal(res.data.data.city.is_active, true);
    });

    // ==================== DISTRICTS ====================
    let district1Id;
    const sharedDistrictSlug = `downtown-${suffix}`;

    await test("18. Get Districts without token -> 200", async () => {
      const res = await request(baseUrl, "GET", "/districts");
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.data.data.districts));
    });

    await test("20. Admin Create District -> 201", async () => {
      const res = await request(baseUrl, "POST", "/districts", {
        token: adminToken,
        body: {
          name: "Downtown Cairo",
          slug: sharedDistrictSlug,
          city_id: city1Id,
          sort_order: 1,
        },
      });
      assert.equal(res.status, 201);
      district1Id = res.data.data.district.id;
      createdDistrictIds.push(district1Id);
    });

    await test("19. Filter Districts by city_id -> 200", async () => {
      const res = await request(
        baseUrl,
        "GET",
        `/districts?city_id=${city1Id}`,
      );
      assert.equal(res.status, 200);
      assert.equal(res.data.data.districts.length, 1);
      assert.equal(res.data.data.districts[0].id, district1Id);
    });

    await test("21. Client Create District -> 403", async () => {
      const res = await request(baseUrl, "POST", "/districts", {
        token: clientToken,
        body: {
          name: "Blocked District",
          slug: `blocked-dist-${suffix}`,
          city_id: city1Id,
        },
      });
      assert.equal(res.status, 403);
    });

    await test("22. Create District with non-existent city -> 404", async () => {
      const fakeCityId = new mongoose.Types.ObjectId().toString();
      const res = await request(baseUrl, "POST", "/districts", {
        token: adminToken,
        body: {
          name: "Ghost District",
          slug: `ghost-${suffix}`,
          city_id: fakeCityId,
        },
      });
      assert.equal(res.status, 404);
    });

    await test("23. Create District in inactive city -> 400", async () => {
      await request(baseUrl, "PATCH", `/cities/${city2Id}/deactivate`, {
        token: adminToken,
      });

      const res = await request(baseUrl, "POST", "/districts", {
        token: adminToken,
        body: {
          name: "Inactive City Dist",
          slug: `inactive-dist-${suffix}`,
          city_id: city2Id,
        },
      });
      assert.equal(res.status, 400);

      await request(baseUrl, "PATCH", `/cities/${city2Id}/activate`, {
        token: adminToken,
      });
    });

    await test("24. Duplicate District slug in same city -> 409", async () => {
      const res = await request(baseUrl, "POST", "/districts", {
        token: adminToken,
        body: {
          name: "Downtown Dup",
          slug: sharedDistrictSlug,
          city_id: city1Id,
        },
      });
      assert.equal(res.status, 409);
    });

    await test("25. Allow same District slug in different city -> 201", async () => {
      const res = await request(baseUrl, "POST", "/districts", {
        token: adminToken,
        body: {
          name: "Downtown Alex",
          slug: sharedDistrictSlug,
          city_id: city2Id,
        },
      });
      assert.equal(res.status, 201);
      createdDistrictIds.push(res.data.data.district.id);
    });

    await test("26. Update District -> 200", async () => {
      const res = await request(
        baseUrl,
        "PATCH",
        `/districts/${district1Id}`,
        {
          token: adminToken,
          body: { name: "Updated Downtown", sort_order: 5 },
        },
      );
      assert.equal(res.status, 200);
      assert.equal(res.data.data.district.name, "Updated Downtown");
      assert.equal(res.data.data.district.sort_order, 5);
    });

    await test("27. Deactivate District -> 200", async () => {
      const res = await request(
        baseUrl,
        "PATCH",
        `/districts/${district1Id}/deactivate`,
        { token: adminToken },
      );
      assert.equal(res.status, 200);
      assert.equal(res.data.data.district.is_active, false);
    });

    await test("28. Deactivated District hidden from visitors -> 404", async () => {
      const detail = await request(baseUrl, "GET", `/districts/${district1Id}`);
      assert.equal(detail.status, 404);

      const list = await request(
        baseUrl,
        "GET",
        `/districts?city_id=${city1Id}`,
      );
      assert.equal(
        list.data.data.districts.some((d) => d.id === district1Id),
        false,
      );
    });

    await test("29. Activate District while City is inactive -> 400", async () => {
      await request(baseUrl, "PATCH", `/cities/${city1Id}/deactivate`, {
        token: adminToken,
      });

      const res = await request(
        baseUrl,
        "PATCH",
        `/districts/${district1Id}/activate`,
        { token: adminToken },
      );
      assert.equal(res.status, 400);
    });

    await test("30. Activate District after activating City -> 200", async () => {
      await request(baseUrl, "PATCH", `/cities/${city1Id}/activate`, {
        token: adminToken,
      });

      const res = await request(
        baseUrl,
        "PATCH",
        `/districts/${district1Id}/activate`,
        { token: adminToken },
      );
      assert.equal(res.status, 200);
      assert.equal(res.data.data.district.is_active, true);
    });

    // ==================== EXTRA VALIDATION & OBJECTID ====================
    await test("31. Invalid ObjectId -> 400", async () => {
      const r1 = await request(baseUrl, "GET", "/categories/not-an-id");
      const r2 = await request(baseUrl, "GET", "/cities/123");
      const r3 = await request(baseUrl, "GET", "/districts/xyz");
      assert.equal(r1.status, 400);
      assert.equal(r2.status, 400);
      assert.equal(r3.status, 400);
    });

    await test("32. Validation error (invalid slug & strict unknown field) -> 400", async () => {
      const r1 = await request(baseUrl, "POST", "/categories", {
        token: adminToken,
        body: { name: "Bad", slug: "INVALID SLUG!" },
      });
      const r2 = await request(baseUrl, "PATCH", `/cities/${city1Id}`, {
        token: adminToken,
        body: { unknown_field: "nope" },
      });
      assert.equal(r1.status, 400);
      assert.equal(r2.status, 400);
    });

    console.log(`\nALL ${passedCount} PHASE 6 TESTS PASSED`);
  } finally {
    await District.deleteMany({ _id: { $in: createdDistrictIds } });
    await City.deleteMany({ _id: { $in: createdCityIds } });
    await Category.deleteMany({ _id: { $in: createdCategoryIds } });
    await User.deleteMany({ _id: { $in: [clientUser._id, adminUser._id] } });
    server.close();
    await mongoose.disconnect();
  }
};

runTests().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});

