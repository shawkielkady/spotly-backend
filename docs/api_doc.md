# Spotly Backend API Documentation

> Generated directly from the implemented Spotly Backend codebase (`/api/v1`).

## Base URL

```text
http://localhost:8000/api/v1
```

## Authentication

Protected endpoints require a JWT Bearer token in the `Authorization` header:

```http
Authorization: Bearer <jwt_token>
```

- **Roles**: `client`, `admin`
- Deactivated users (`isActive: false`) are rejected with `403 Account is deactivated`.

## Standard Response Formats

### Success (`ApiResponse`)

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Operation successful",
  "data": {}
}
```

> Note: `/api/v1/health`, `/api/v1/auth/register`, and `/api/v1/auth/login` return `{ "success": true, "message": "...", "data": { ... } }` without `statusCode`.

### Error (`errorHandler` / `ApiError`)

```json
{
  "success": false,
  "statusCode": 400,
  "message": "Validation failed",
  "errors": [
    {
      "field": "body.email",
      "message": "Invalid email address"
    }
  ]
}
```

### Pagination Metadata

Paginated list endpoints return `pagination` inside `data`:

```json
{
  "currentPage": 1,
  "limit": 10,
  "totalItems": 25,
  "totalPages": 3,
  "hasNextPage": true,
  "hasPrevPage": false
}
```

---

## 1. Health

### `GET /api/v1/health`
- **Access**: Public
- **Response `200`**:
```json
{
  "success": true,
  "message": "Spotly API is running",
  "data": {
    "environment": "development",
    "timestamp": "2026-12-06T14:00:00.000Z"
  }
}
```

---

## 2. Authentication (`/api/v1/auth`)

### `POST /api/v1/auth/register`
- **Access**: Public (always creates a `client` account)
- **Body** (`application/json`, `.strict()`):
  - `full_name`: string (2–100 chars, required)
  - `email`: valid email (required)
  - `phone`: string (10–20 chars, required)
  - `password`: string (8–64 chars, required)
  - `password_confirmation`: string (must match `password`, required)
  - `agreed_terms`: boolean (`true`, required)
- **Response `201`**: `{ success: true, message, data: { user: { id, full_name, email, phone, role } } }`
- **Errors**: `400` validation failed, `409` email already registered

### `POST /api/v1/auth/login`
- **Access**: Public
- **Body** (`application/json`, `.strict()`):
  - `email`: valid email (required)
  - `password`: string (min 1 char, required)
- **Response `200`**:
```json
{
  "success": true,
  "message": "Logged in successfully",
  "data": {
    "token": "<jwt_token>",
    "user": {
      "id": "...",
      "full_name": "...",
      "email": "...",
      "phone": "...",
      "role": "client"
    }
  }
}
```
- **Errors**: `401` invalid credentials, `403` account deactivated

---

## 3. Users (`/api/v1/users`)

All endpoints require `authenticate`.

### `GET /api/v1/users/me`
- **Access**: `client`, `admin`
- **Response `200`**: `data.user` (`id`, `full_name`, `email`, `phone`, `role`, `avatar`, `is_active`, `created_at`, `updated_at`)

### `PATCH /api/v1/users/me`
- **Access**: `client`, `admin`
- **Body** (`.strict()`, at least one field required):
  - `full_name` (optional, 2–100 chars)
  - `phone` (optional, 10–20 chars)
  - `avatar` (optional, valid URL or `null`)
- **Note**: `email`, `role`, `isActive`, and `password` are rejected (`400`).
- **Response `200`**: updated `data.user`

### `PATCH /api/v1/users/me/password`
- **Access**: `client`, `admin`
- **Body** (`.strict()`):
  - `current_password`: string (required)
  - `new_password`: string (8–64 chars, must differ from `current_password`)
  - `password_confirmation`: string (must match `new_password`)
- **Response `200`**: `Password changed successfully`
- **Errors**: `401` incorrect current password, `400` validation error

### `GET /api/v1/users`
- **Access**: `admin`
- **Query** (`.strict()`): `page`, `limit`, `search` (matches `fullName`/`email`/`phone`), `role` (`client` | `admin`), `is_active` (`"true"` | `"false"`), `sort` (`newest` | `oldest` | `name_asc` | `name_desc`)
- **Response `200`**: `data: { users, pagination }`

### `GET /api/v1/users/:id`
- **Access**: `admin`
- **Response `200`**: `data.user` (`404` if not found, `400` invalid ObjectId)

### `PATCH /api/v1/users/:id/activate`
- **Access**: `admin`
- **Response `200`**: `data.user` (`is_active: true`)

### `PATCH /api/v1/users/:id/deactivate`
- **Access**: `admin`
- **Rules**: Cannot deactivate own account (`400`) or another `admin` (`403`).
- **Response `200`**: `data.user` (`is_active: false`)

---

## 4. Categories (`/api/v1/categories`)

### `GET /api/v1/categories`
- **Access**: Public
- **Query** (`.strict()`): `page`, `limit`
- **Behavior**: Returns active categories (`isActive: true`) sorted by `sortOrder`, `name`.
- **Response `200`**: `data: { categories, pagination }`

### `GET /api/v1/categories/:id`
- **Access**: Public
- **Response `200`**: `data.category` (`404` if missing or inactive)

### `POST /api/v1/categories`
- **Access**: `admin`
- **Body** (`.strict()`): `name` (2–100), `slug` (lowercase alphanumeric + hyphens), `description` (optional, max 500), `icon` (optional, string or `null`), `sort_order` (optional, int >= 0)
- **Response `201`**: `data.category` (`409` duplicate slug)

### `PATCH /api/v1/categories/:id`
- **Access**: `admin`
- **Body** (`.strict()`, >= 1 field): `name`, `slug`, `description`, `icon`, `sort_order`
- **Response `200`**: `data.category`

### `PATCH /api/v1/categories/:id/activate` & `PATCH /api/v1/categories/:id/deactivate`
- **Access**: `admin`
- **Response `200`**: `data.category`

---

## 5. Cities (`/api/v1/cities`)

### `GET /api/v1/cities`
- **Access**: Public
- **Query** (`.strict()`): `page`, `limit`
- **Behavior**: Returns active cities sorted by `sortOrder`, `name`.
- **Response `200`**: `data: { cities, pagination }`

### `GET /api/v1/cities/:id`
- **Access**: Public
- **Response `200`**: `data.city` (`404` if missing or inactive)

### `POST /api/v1/cities`
- **Access**: `admin`
- **Body** (`.strict()`): `name` (2–100), `slug`, `sort_order` (optional, int >= 0)
- **Response `201`**: `data.city` (`409` duplicate slug)

### `PATCH /api/v1/cities/:id`
- **Access**: `admin`
- **Body** (`.strict()`, >= 1 field): `name`, `slug`, `sort_order`
- **Response `200`**: `data.city`

### `PATCH /api/v1/cities/:id/activate` & `PATCH /api/v1/cities/:id/deactivate`
- **Access**: `admin`
- **Response `200`**: `data.city`

---

## 6. Districts (`/api/v1/districts`)

### `GET /api/v1/districts`
- **Access**: Public
- **Query** (`.strict()`): `page`, `limit`, `city_id` (ObjectId, optional)
- **Behavior**: Returns active districts belonging to active cities, sorted by `sortOrder`, `name`.
- **Response `200`**: `data: { districts, pagination }`

### `GET /api/v1/districts/:id`
- **Access**: Public
- **Response `200`**: `data.district` (`404` if district or parent city is missing/inactive)

### `POST /api/v1/districts`
- **Access**: `admin`
- **Body** (`.strict()`): `name` (2–100), `slug`, `city_id` (ObjectId, must exist & be active), `sort_order` (optional, int >= 0)
- **Response `201`**: `data.district` (`404` missing city, `400` inactive city, `409` duplicate `(city, slug)`)

### `PATCH /api/v1/districts/:id`
- **Access**: `admin`
- **Body** (`.strict()`, >= 1 field): `name`, `slug`, `city_id`, `sort_order`
- **Response `200`**: `data.district`

### `PATCH /api/v1/districts/:id/activate` & `PATCH /api/v1/districts/:id/deactivate`
- **Access**: `admin`
- **Rules**: Activating fails (`400`) if the parent city is inactive.
- **Response `200`**: `data.district`

---

## 7. Spaces (`/api/v1/spaces`)

### `GET /api/v1/spaces`
- **Access**: Public
- **Query** (`.strict()`): `page`, `limit`, `search`, `category` (ObjectId), `city` (ObjectId), `district` (ObjectId), `min_price`, `max_price`, `sort_by` (`newest` | `price_asc` | `price_desc`)
- **Behavior**: Returns `published` spaces only.
- **Response `200`**: `data: { spaces, pagination }`

### `GET /api/v1/spaces/featured`
- **Access**: Public
- **Query** (`.strict()`): `page`, `limit`
- **Behavior**: Returns spaces with `status: "published"` and `isFeatured: true`, sorted by `{ updatedAt: -1, createdAt: -1 }`.
- **Response `200`**: `data: { spaces, pagination }`

### `GET /api/v1/spaces/:id`
- **Access**: Public (optional Bearer token)
- **Behavior**: Public/`client` users see `published` spaces only (`404` for `draft`/`archived`); `admin` tokens can access spaces in any status.
- **Response `200`**: `data.space`

### `POST /api/v1/spaces`
- **Access**: `admin`
- **Body**: `multipart/form-data` (`.strict()`)
  - Files: `images` (up to 10 files, `image/jpeg`, `image/png`, `image/webp`, max 5MB each)
  - Fields: `title`, `description`, `category`, `city`, `district`, `address`, `area`, `height` (optional), `price_per_day`, `min_booking_days` (optional), `amenities` (JSON array or comma-separated string, optional), `longitude`, `latitude` (optional)
- **Behavior**: Validates active category/city/district (district must belong to city). Starts in `draft` status. Cleans up uploaded Cloudinary images if DB creation fails.
- **Response `201`**: `data.space`

### `PATCH /api/v1/spaces/:id`
- **Access**: `admin`
- **Body**: `multipart/form-data` or `application/json` (`.strict()`) — partial update of allowed fields; new `images` are appended to existing images.
- **Response `200`**: `data.space`

### `PATCH /api/v1/spaces/:id/status`
- **Access**: `admin`
- **Body** (`.strict()`): `{ "status": "draft" | "published" | "archived" }`
- **Response `200`**: `data.space`

### `PATCH /api/v1/spaces/:id/featured`
- **Access**: `admin`
- **Body** (`.strict()`): `{ "is_featured": true | false }`
- **Rules**: Only `published` spaces can be marked `is_featured: true` (`400` otherwise).
- **Response `200`**: `data.space`

---

## 8. Favorites (`/api/v1/favorites`)

All endpoints require `authenticate` and `authorize("client")`.

### `POST /api/v1/favorites/:spaceId`
- **Response `201`**: `data.favorite` (`id`, `space_id`, `created_at`)
- **Errors**: `404` missing space, `400` non-published space, `409` duplicate favorite

### `GET /api/v1/favorites`
- **Query** (`.strict()`): `page`, `limit`
- **Behavior**: Returns only the current client's favorites for `published` spaces with populated `space` details (`id`, `title`, `description`, `category`, `city`, `district`, `address`, `area`, `price_per_day`, `cover_image`, `rating_average`, `reviews_count`).
- **Response `200`**: `data: { favorites, pagination }`

### `DELETE /api/v1/favorites/:spaceId`
- **Response `200`**: `Space removed from favorites` (`404` if favorite not found for current user)

---

## 9. Bookings (`/api/v1/bookings`)

All endpoints require `authenticate`.

### `POST /api/v1/bookings`
- **Access**: `client`
- **Body** (`.strict()`): `space_id` (ObjectId), `start_date` (ISO date), `end_date` (ISO date > `start_date`)
- **Rules**: Space must be `published`; `start_date >= today`; `days >= space.minBookingDays`; overlaps checked against `approved` bookings (start-inclusive, end-exclusive); `days` and `pricing` snapshot calculated from global `Settings`; starts in `pending` status.
- **Response `201`**: `data` contains the created Booking document.

### `GET /api/v1/bookings`
- **Access**: `client` (own bookings only), `admin` (all bookings)
- **Query** (`.strict()`): `page`, `limit`
- **Response `200`**: `data: { bookings, pagination }`

### `GET /api/v1/bookings/:id`
- **Access**: `client` (own booking only, `403` otherwise), `admin` (any booking)
- **Response `200`**: `data` contains Booking document.

### `PATCH /api/v1/bookings/:id/approve`
- **Access**: `admin`
- **Behavior**: Runs inside a MongoDB transaction with Space write-lock, re-checks overlapping approved bookings (`409` on conflict), sets `status: "approved"`.
- **Response `200`**: updated Booking

### `PATCH /api/v1/bookings/:id/reject`
- **Access**: `admin`
- **Body** (`.strict()`): `{ "rejection_reason": "..." }` (3–500 chars)
- **Response `200`**: updated Booking

### `PATCH /api/v1/bookings/:id/cancel`
- **Access**: `client` (owner only, `pending` or `approved` bookings only)
- **Response `200`**: updated Booking

### `PATCH /api/v1/bookings/:id/complete`
- **Access**: `admin` (`approved` bookings only, and only when `now >= endDate`)
- **Response `200`**: updated Booking

---

## 10. Payments (`/api/v1/payments`)

All endpoints require `authenticate`.

### `POST /api/v1/payments/bookings/:bookingId/receipt`
- **Access**: `client` (booking owner only, booking must be `approved`)
- **Body**: `multipart/form-data` (`.strict()`)
  - File: `receipt` (required, JPEG/PNG/WebP <= 5MB)
  - Fields: `sender_name` (optional, max 100), `sender_phone` (optional, max 20)
- **Behavior**: Uses `booking.pricing.total` and `booking.pricing.currency`. Rejects duplicate if `pending_verification` or `verified`. If `rejected`, updates the existing Payment document and deletes the old Cloudinary receipt.
- **Response `201`**: `data` contains Payment document.

### `GET /api/v1/payments`
- **Access**: `client` (own bookings' payments), `admin` (all payments)
- **Query** (`.strict()`): `page`, `limit`
- **Response `200`**: `data: { payments, pagination }`

### `GET /api/v1/payments/:paymentId`
- **Access**: `client` (own payment only), `admin` (any payment)
- **Response `200`**: `data` contains Payment document.

### `PATCH /api/v1/payments/:paymentId/verify`
- **Access**: `admin` (only `pending_verification` payments)
- **Response `200`**: updated Payment (`status: "verified"`)

### `PATCH /api/v1/payments/:paymentId/reject`
- **Access**: `admin` (only `pending_verification` payments)
- **Body** (`.strict()`): `{ "rejection_reason": "..." }` (3–500 chars)
- **Response `200`**: updated Payment (`status: "rejected"`)

---

## 11. Reviews (`/api/v1/reviews`)

### `GET /api/v1/reviews/spaces/:spaceId`
- **Access**: Public
- **Query** (`.strict()`): `page`, `limit`
- **Behavior**: Returns visible reviews (`isVisible: true`) for a `published` space (`404` if space missing/unpublished).
- **Response `200`**: `data: { reviews, pagination }`

### `POST /api/v1/reviews`
- **Access**: `client`
- **Body** (`.strict()`): `booking_id` (ObjectId), `rating` (integer 1–5), `comment` (optional, max 1000 chars)
- **Rules**: Booking must belong to client, be `completed`, and have a `verified` payment. One review per booking (`409` on duplicate). Updates Space `ratingAverage` and `reviewsCount` transactionally.
- **Response `201`**: `data: { review }`

### `GET /api/v1/reviews/my-reviews`
- **Access**: `client`
- **Query** (`.strict()`): `page`, `limit`
- **Response `200`**: `data: { reviews, pagination }`

### `GET /api/v1/reviews`
- **Access**: `admin`
- **Query** (`.strict()`): `page`, `limit`, `is_visible` (`"true"` | `"false"`), `rating` (int 1–5), `space_id` (ObjectId)
- **Response `200`**: `data: { reviews, pagination }`

### `PATCH /api/v1/reviews/:reviewId/visibility`
- **Access**: `admin`
- **Body** (`.strict()`): `{ "is_visible": true | false }`
- **Behavior**: Updates visibility and recalculates Space `ratingAverage` and `reviewsCount` transactionally.
- **Response `200`**: `data: { review }`

### `DELETE /api/v1/reviews/:reviewId`
- **Access**: `admin`
- **Behavior**: Deletes review and recalculates Space `ratingAverage` and `reviewsCount` transactionally.
- **Response `200`**: `Review deleted successfully`

---

## 12. Settings (`/api/v1/settings`)

### `GET /api/v1/settings`
- **Access**: Public
- **Response `200`**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Settings retrieved successfully",
  "data": {
    "settings": {
      "service_fee_type": "percentage",
      "service_fee_value": 10,
      "vat_percentage": 14,
      "currency": "EGP",
      "instapay_receiver_name": "",
      "instapay_receiver_phone": ""
    }
  }
}
```

### `GET /api/v1/settings/admin`
- **Access**: `admin`
- **Response `200`**: Complete settings including `id`, `key`, `created_at`, `updated_at`.

### `PATCH /api/v1/settings`
- **Access**: `admin`
- **Body** (`.strict()`, >= 1 field):
  - `service_fee_type`: `"fixed" | "percentage"`
  - `service_fee_value`: number >= 0
  - `vat_percentage`: number 0–100
  - `currency`: string 1–10 chars
  - `instapay_receiver_name`: string max 100 chars
  - `instapay_receiver_phone`: string 10–20 chars (`/^[0-9+\-\s()]+$/`)
- **Response `200`**: updated admin `data.settings`

---

## 13. Complaints (`/api/v1/complaints`)

All endpoints require `authenticate`.

### `POST /api/v1/complaints`
- **Access**: `client`
- **Body** (`.strict()`):
  - `phone`: Egyptian mobile string matching `/^01[0125][0-9]{8}$/` (required)
  - `title`: trimmed string, 8–50 chars (required)
  - `description`: trimmed string, 1–500 chars (required)
  - `booking`: optional Booking ObjectId (if provided, must exist `404` and belong to `req.user._id` `403`)
- **Response `201`**: `data.complaint` (`status: "pending"`, `adminNotes` excluded from client responses)

### `GET /api/v1/complaints`
- **Access**: `client`, `admin`
- **Query** (`.strict()`): `page`, `limit`, `status` (`pending` | `in_progress` | `resolved` | `closed`)
- **Behavior**: Clients see only their own complaints (`adminNotes` excluded); Admins see all complaints (`adminNotes` included). Sorted by `createdAt: -1`.
- **Response `200`**: `data: { complaints, pagination }`

### `GET /api/v1/complaints/:id`
- **Access**: `client`, `admin`
- **Behavior**: Admins can view any complaint (with `adminNotes`); Clients can only view their own (`404` if missing or owned by another client, without `adminNotes`).
- **Response `200`**: `data.complaint`

### `PATCH /api/v1/complaints/:id`
- **Access**: `admin`
- **Body** (`.strict()`, at least one field required):
  - `status`: `"pending" | "in_progress" | "resolved" | "closed"`
  - `adminNotes`: trimmed string, max 1000 chars (omitting preserves existing note)
- **Allowed Status Transitions**:
  - `pending` → `in_progress`, `resolved`
  - `in_progress` → `resolved`
  - `resolved` → `in_progress`, `closed`
  - `closed` → none (`400` on any transition)
- **Response `200`**: updated `data.complaint` (with `adminNotes`)

---

## 14. Admin Dashboard (`/api/v1/dashboard`)

All endpoints require `authenticate` + `authorize("admin")`. Unauthenticated requests return `401`; non-admin (`client`) or deactivated admin accounts return `403`.

### `GET /api/v1/dashboard/overview`
- **Access**: `admin`
- **Behavior**: Returns platform summary counts computed concurrently via `Promise.all()`.
  - `clientsCount`: users with `role: "client"` only
  - `publishedSpacesCount`: spaces with `status: "published"`
  - `pendingBookingsCount`: bookings with `status: "pending"`
  - `approvedBookingsCount`: bookings with `status: "approved"`
  - `pendingPaymentsCount`: payments with `status: "pending_verification"`
- **Response `200`**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Dashboard overview retrieved successfully",
  "data": {
    "clientsCount": 12,
    "publishedSpacesCount": 8,
    "pendingBookingsCount": 4,
    "approvedBookingsCount": 15,
    "pendingPaymentsCount": 3
  }
}
```

### `GET /api/v1/dashboard/bookings-chart`
- **Access**: `admin`
- **Behavior**: Returns booking creation counts per day for the last 7 consecutive UTC calendar days (including today), sorted oldest to newest. Includes all booking statuses and fills days without bookings with `count: 0`.
- **Response `200`**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Bookings chart retrieved successfully",
  "data": [
    { "date": "2026-12-21", "count": 2 },
    { "date": "2026-12-22", "count": 0 },
    { "date": "2026-12-23", "count": 5 },
    { "date": "2026-12-24", "count": 1 },
    { "date": "2026-12-25", "count": 0 },
    { "date": "2026-12-26", "count": 3 },
    { "date": "2026-12-27", "count": 2 }
  ]
}
```

### `GET /api/v1/dashboard/payments-chart`
- **Access**: `admin`
- **Behavior**: Returns payment creation counts per day (by `createdAt`, not revenue or verification date) for the last 7 consecutive UTC calendar days (including today), sorted oldest to newest. Includes all payment statuses (`pending_verification`, `verified`, `rejected`) and fills days without payments with `count: 0`.
- **Response `200`**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Payments chart retrieved successfully",
  "data": [
    { "date": "2026-12-21", "count": 1 },
    { "date": "2026-12-22", "count": 0 },
    { "date": "2026-12-23", "count": 2 },
    { "date": "2026-12-24", "count": 0 },
    { "date": "2026-12-25", "count": 0 },
    { "date": "2026-12-26", "count": 1 },
    { "date": "2026-12-27", "count": 1 }
  ]
}
```

### `GET /api/v1/dashboard/recent-bookings`
- **Access**: `admin`
- **Behavior**: Returns up to 5 most recently created bookings (`createdAt: -1`) with populated client name and space title. Excludes sensitive user data.
- **Response `200`**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Recent bookings retrieved successfully",
  "data": [
    {
      "id": "676e8f1a2b3c4d5e6f7a8b9c",
      "bookingCode": "SPT-A1B2C3D4E5",
      "clientName": "Sara Mahmoud",
      "spaceTitle": "Downtown Flagship Kiosk",
      "startDate": "2026-12-25T00:00:00.000Z",
      "endDate": "2026-12-28T00:00:00.000Z",
      "totalAmount": 1881,
      "currency": "EGP",
      "status": "pending",
      "createdAt": "2026-12-27T10:00:00.000Z"
    }
  ]
}
```

### `GET /api/v1/dashboard/recent-payments`
- **Access**: `admin`
- **Behavior**: Returns up to 5 most recently created payments (`createdAt: -1`) with populated booking code and client name. Excludes sensitive sender/user/receipt details.
- **Response `200`**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Recent payments retrieved successfully",
  "data": [
    {
      "id": "676e8f1a2b3c4d5e6f7a8b9d",
      "bookingCode": "SPT-A1B2C3D4E5",
      "clientName": "Omar Hassan",
      "amount": 1881,
      "currency": "EGP",
      "method": "instapay",
      "status": "verified",
      "createdAt": "2026-12-27T10:15:00.000Z"
    }
  ]
}
```

### `GET /api/v1/dashboard/recent-spaces`
- **Access**: `admin`
- **Behavior**: Returns up to 5 most recently created spaces across all statuses (`draft`, `published`, `archived`), sorted by `createdAt: -1`, with cover image URL (`null` if none), category name, and city name.
- **Response `200`**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Recent spaces retrieved successfully",
  "data": [
    {
      "id": "676e8f1a2b3c4d5e6f7a8b9e",
      "title": "Downtown Flagship Kiosk",
      "coverImage": "https://res.cloudinary.com/demo/image/upload/cover.png",
      "categoryName": "Kiosk",
      "cityName": "Cairo",
      "pricePerDay": 500,
      "status": "published",
      "isFeatured": true,
      "createdAt": "2026-12-27T09:00:00.000Z"
    }
  ]
}
```

