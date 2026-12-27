import User from "../users/userModel.js";
import Space from "../spaces/spaceModel.js";
import Booking from "../bookings/bookingModel.js";
import Payment from "../payements/payementModel.js";
import "../categories/categoryModel.js";
import "../locations/cityModel.js";

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const BOOKINGS_CHART_DAYS = 7;
const PAYMENTS_CHART_DAYS = 7;
const RECENT_ITEMS_LIMIT = 5;

const getUtcDayStart = (date) =>
  new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );

const getCoverImageUrl = (images = []) => {
  if (!Array.isArray(images) || images.length === 0) {
    return null;
  }

  const cover = images.find((image) => image.isCover);
  return cover?.url ?? images[0]?.url ?? null;
};

export const getDashboardOverview = async () => {
  const [
    clientsCount,
    publishedSpacesCount,
    pendingBookingsCount,
    approvedBookingsCount,
    pendingPaymentsCount,
  ] = await Promise.all([
    User.countDocuments({ role: "client" }),
    Space.countDocuments({ status: "published" }),
    Booking.countDocuments({ status: "pending" }),
    Booking.countDocuments({ status: "approved" }),
    Payment.countDocuments({ status: "pending_verification" }),
  ]);

  return {
    clientsCount,
    publishedSpacesCount,
    pendingBookingsCount,
    approvedBookingsCount,
    pendingPaymentsCount,
  };
};

export const getBookingsChart = async () => {
  const todayStart = getUtcDayStart(new Date());
  const startDate = new Date(
    todayStart.getTime() - (BOOKINGS_CHART_DAYS - 1) * DAY_IN_MS,
  );

  const aggregated = await Booking.aggregate([
    {
      $match: {
        createdAt: { $gte: startDate },
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m-%d",
            date: "$createdAt",
            timezone: "UTC",
          },
        },
        count: { $sum: 1 },
      },
    },
    {
      $sort: { _id: 1 },
    },
  ]);

  const countsByDate = new Map(
    aggregated.map((entry) => [entry._id, entry.count]),
  );

  return Array.from({ length: BOOKINGS_CHART_DAYS }, (_, index) => {
    const day = new Date(startDate.getTime() + index * DAY_IN_MS);
    const date = day.toISOString().slice(0, 10);

    return {
      date,
      count: countsByDate.get(date) ?? 0,
    };
  });
};

export const getPaymentsChart = async () => {
  const todayStart = getUtcDayStart(new Date());
  const startDate = new Date(
    todayStart.getTime() - (PAYMENTS_CHART_DAYS - 1) * DAY_IN_MS,
  );

  const aggregated = await Payment.aggregate([
    {
      $match: {
        createdAt: { $gte: startDate },
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m-%d",
            date: "$createdAt",
            timezone: "UTC",
          },
        },
        count: { $sum: 1 },
      },
    },
    {
      $sort: { _id: 1 },
    },
  ]);

  const countsByDate = new Map(
    aggregated.map((entry) => [entry._id, entry.count]),
  );

  return Array.from({ length: PAYMENTS_CHART_DAYS }, (_, index) => {
    const day = new Date(startDate.getTime() + index * DAY_IN_MS);
    const date = day.toISOString().slice(0, 10);

    return {
      date,
      count: countsByDate.get(date) ?? 0,
    };
  });
};

export const getRecentBookings = async () => {
  const bookings = await Booking.find()
    .select(
      "bookingCode client space startDate endDate pricing.total pricing.currency status createdAt",
    )
    .populate("client", "fullName")
    .populate("space", "title")
    .sort({ createdAt: -1 })
    .limit(RECENT_ITEMS_LIMIT)
    .lean();

  return bookings.map((booking) => ({
    id: booking._id,
    bookingCode: booking.bookingCode,
    clientName: booking.client?.fullName ?? null,
    spaceTitle: booking.space?.title ?? null,
    startDate: booking.startDate,
    endDate: booking.endDate,
    totalAmount: booking.pricing?.total ?? 0,
    currency: booking.pricing?.currency ?? "EGP",
    status: booking.status,
    createdAt: booking.createdAt,
  }));
};

export const getRecentPayments = async () => {
  const payments = await Payment.find()
    .select("booking amount currency method status createdAt")
    .populate({
      path: "booking",
      select: "bookingCode client",
      populate: {
        path: "client",
        select: "fullName",
      },
    })
    .sort({ createdAt: -1 })
    .limit(RECENT_ITEMS_LIMIT)
    .lean();

  return payments.map((payment) => ({
    id: payment._id,
    bookingCode: payment.booking?.bookingCode ?? null,
    clientName: payment.booking?.client?.fullName ?? null,
    amount: payment.amount,
    currency: payment.currency,
    method: payment.method,
    status: payment.status,
    createdAt: payment.createdAt,
  }));
};

export const getRecentSpaces = async () => {
  const spaces = await Space.find()
    .select("title images category city pricePerDay status isFeatured createdAt")
    .populate("category", "name")
    .populate("city", "name")
    .sort({ createdAt: -1 })
    .limit(RECENT_ITEMS_LIMIT)
    .lean();

  return spaces.map((space) => ({
    id: space._id,
    title: space.title,
    coverImage: getCoverImageUrl(space.images),
    categoryName: space.category?.name ?? null,
    cityName: space.city?.name ?? null,
    pricePerDay: space.pricePerDay,
    status: space.status,
    isFeatured: space.isFeatured,
    createdAt: space.createdAt,
  }));
};
