import asyncHandler from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/ApiResponse.js";
import {
  getBookingsChart,
  getDashboardOverview,
  getPaymentsChart,
  getRecentBookings,
  getRecentPayments,
  getRecentSpaces,
} from "./dashboard.service.js";

export const getDashboardOverviewController = asyncHandler(async (req, res) => {
  const overview = await getDashboardOverview();

  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        "Dashboard overview retrieved successfully",
        overview,
      ),
    );
});

export const getBookingsChartController = asyncHandler(async (req, res) => {
  const chart = await getBookingsChart();

  res
    .status(200)
    .json(new ApiResponse(200, "Bookings chart retrieved successfully", chart));
});

export const getPaymentsChartController = asyncHandler(async (req, res) => {
  const chart = await getPaymentsChart();

  res
    .status(200)
    .json(new ApiResponse(200, "Payments chart retrieved successfully", chart));
});

export const getRecentBookingsController = asyncHandler(async (req, res) => {
  const bookings = await getRecentBookings();

  res
    .status(200)
    .json(
      new ApiResponse(200, "Recent bookings retrieved successfully", bookings),
    );
});

export const getRecentPaymentsController = asyncHandler(async (req, res) => {
  const payments = await getRecentPayments();

  res
    .status(200)
    .json(
      new ApiResponse(200, "Recent payments retrieved successfully", payments),
    );
});

export const getRecentSpacesController = asyncHandler(async (req, res) => {
  const spaces = await getRecentSpaces();

  res
    .status(200)
    .json(new ApiResponse(200, "Recent spaces retrieved successfully", spaces));
});

