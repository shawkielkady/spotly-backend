import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import mongoose from "mongoose";

import app from "../src/app.js";
import { connectDB } from "../src/config/database.js";
import User from "../src/modules/users/userModel.js";

const assertNoPasswordInObject = (obj, context) => {
  const json = JSON.stringify(obj);
  assert.equal(
    /"password"\s*:/.test(json),
    false,
    `Password field leaked in response for: ${context}`,
  );
};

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
  assertNoPasswordInObject(data, `${method} ${path}`);
  return { status: res.status, data };
};

const runTests = async () => {
  await connectDB();

  const suffix = Date.now();
  const clientEmail = `test.client.${suffix}@spotly.test`;
  const adminEmail = `test.admin.${suffix}@spotly.test`;
  const initialPassword = "Password123!";
  const updatedPassword = "NewPassword456!";

  const hashedPassword = await bcrypt.hash(initialPassword, 10);

  const [clientUser, adminUser] = await User.create([
    {
      fullName: "Test Client",
      email: clientEmail,
      phone: "01012345678",
      password: hashedPassword,
      role: "client",
      agreedTermsAt: new Date(),
    },
    {
      fullName: "Test Admin",
      email: adminEmail,
      phone: "01087654321",
      password: hashedPassword,
      role: "admin",
      agreedTermsAt: new Date(),
    },
  ]);

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  const results = [];
  const record = (name, fn) => async () => {
    await fn();
    results.push(`PASS: ${name}`);
    console.log(`PASS: ${name}`);
  };

  try {
    const clientLogin = await request(baseUrl, "POST", "/auth/login", {
      body: { email: clientEmail, password: initialPassword },
    });
    assert.equal(clientLogin.status, 200);
    const clientToken = clientLogin.data.data.token;

    const adminLogin = await request(baseUrl, "POST", "/auth/login", {
      body: { email: adminEmail, password: initialPassword },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.data.data.token;

    // 1. Get Profile without token
    await record("1. Get Profile without token -> 401", async () => {
      const res = await request(baseUrl, "GET", "/users/me");
      assert.equal(res.status, 401);
      assert.equal(res.data.success, false);
    })();

    // 2. Get Profile with Client token
    await record("2. Get Profile with Client token -> 200", async () => {
      const res = await request(baseUrl, "GET", "/users/me", {
        token: clientToken,
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.success, true);
      assert.equal(res.data.data.user.email, clientEmail);
    })();

    // 3. Update Profile with valid data
    await record("3. Update Profile with valid data -> 200", async () => {
      const res = await request(baseUrl, "PATCH", "/users/me", {
        token: clientToken,
        body: {
          full_name: "Updated Client",
          phone: "01111111111",
          avatar: "https://example.com/avatar.png",
        },
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.data.user.full_name, "Updated Client");
      assert.equal(res.data.data.user.phone, "01111111111");
      assert.equal(
        res.data.data.user.avatar,
        "https://example.com/avatar.png",
      );
    })();

    // 4. Update Profile attempting to change role
    await record("4. Update Profile with role change -> 400", async () => {
      const res = await request(baseUrl, "PATCH", "/users/me", {
        token: clientToken,
        body: { role: "admin" },
      });
      assert.equal(res.status, 400);
      assert.equal(res.data.success, false);
    })();

    // 5. Update Profile attempting to change email
    await record("5. Update Profile with email change -> 400", async () => {
      const res = await request(baseUrl, "PATCH", "/users/me", {
        token: clientToken,
        body: { email: "hacked@spotly.test" },
      });
      assert.equal(res.status, 400);
      assert.equal(res.data.success, false);
    })();

    // 6. Change Password with valid current password
    await record("6. Change Password with valid password -> 200", async () => {
      const res = await request(baseUrl, "PATCH", "/users/me/password", {
        token: clientToken,
        body: {
          current_password: initialPassword,
          new_password: updatedPassword,
          password_confirmation: updatedPassword,
        },
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.success, true);

      const loginAfter = await request(baseUrl, "POST", "/auth/login", {
        body: { email: clientEmail, password: updatedPassword },
      });
      assert.equal(loginAfter.status, 200);
    })();

    // 7. Change Password with wrong current password
    await record("7. Change Password with wrong password -> 401", async () => {
      const res = await request(baseUrl, "PATCH", "/users/me/password", {
        token: clientToken,
        body: {
          current_password: "WrongPassword999!",
          new_password: "AnotherPassword123!",
          password_confirmation: "AnotherPassword123!",
        },
      });
      assert.equal(res.status, 401);
      assert.equal(res.data.success, false);
    })();

    // 8. Change Password with mismatched confirmation
    await record(
      "8. Change Password with mismatched confirmation -> 400",
      async () => {
        const res = await request(baseUrl, "PATCH", "/users/me/password", {
          token: clientToken,
          body: {
            current_password: updatedPassword,
            new_password: "AnotherPassword123!",
            password_confirmation: "DoesNotMatch123!",
          },
        });
        assert.equal(res.status, 400);
        assert.equal(res.data.success, false);
      },
    )();

    // 9. Get All Users with Admin token
    await record("9. Get All Users with Admin token -> 200", async () => {
      const res = await request(
        baseUrl,
        "GET",
        `/users?page=1&limit=5&search=${encodeURIComponent(clientEmail)}&role=client&is_active=true`,
        { token: adminToken },
      );
      assert.equal(res.status, 200);
      assert.equal(res.data.data.users.length, 1);
      assert.equal(res.data.data.users[0].email, clientEmail);
      assert.ok(res.data.data.pagination);
      assert.equal(res.data.data.pagination.currentPage, 1);
    })();

    // 10. Get All Users with Client token
    await record("10. Get All Users with Client token -> 403", async () => {
      const res = await request(baseUrl, "GET", "/users", {
        token: clientToken,
      });
      assert.equal(res.status, 403);
      assert.equal(res.data.success, false);
    })();

    // 11. Get User Details for existing user
    await record("11. Get User Details (existing) -> 200", async () => {
      const res = await request(baseUrl, "GET", `/users/${clientUser._id}`, {
        token: adminToken,
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.data.user.email, clientEmail);
    })();

    // 12. Get User Details for non-existent user
    await record("12. Get User Details (non-existent) -> 404", async () => {
      const fakeId = new mongoose.Types.ObjectId().toString();
      const res = await request(baseUrl, "GET", `/users/${fakeId}`, {
        token: adminToken,
      });
      assert.equal(res.status, 404);
      assert.equal(res.data.success, false);
    })();

    // 13 & 14. Deactivate & Activate User
    await record("13. Deactivate User -> 200 & blocks access", async () => {
      const res = await request(
        baseUrl,
        "PATCH",
        `/users/${clientUser._id}/deactivate`,
        { token: adminToken },
      );
      assert.equal(res.status, 200);
      assert.equal(res.data.data.user.is_active, false);

      const blocked = await request(baseUrl, "GET", "/users/me", {
        token: clientToken,
      });
      assert.equal(blocked.status, 403);
    })();

    await record("14. Activate User -> 200 & restores access", async () => {
      const res = await request(
        baseUrl,
        "PATCH",
        `/users/${clientUser._id}/activate`,
        { token: adminToken },
      );
      assert.equal(res.status, 200);
      assert.equal(res.data.data.user.is_active, true);

      const restored = await request(baseUrl, "GET", "/users/me", {
        token: clientToken,
      });
      assert.equal(restored.status, 200);
    })();

    // 15. Password never returned in any response (checked on every request)
    results.push("PASS: 15. No password field in any API response");
    console.log("PASS: 15. No password field in any API response");
    console.log(`\nALL ${results.length} CHECKS PASSED`);
  } finally {
    await User.deleteMany({ _id: { $in: [clientUser._id, adminUser._id] } });
    server.close();
    await mongoose.disconnect();
  }
};

runTests().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});

