import Complaint from "./ComplainModel.js";
import Booking from "../bookings/bookingModel.js";
import ApiError from "../../utils/ApiError.js";
import { getPagination, getPaginationMeta } from "../../utils/pagination.js";

const ALLOWED_STATUS_TRANSITIONS = {
  pending: ["in_progress", "resolved"],
  in_progress: ["resolved"],
  resolved: ["in_progress", "closed"],
  closed: [],
};

export const createComplaint = async (userId, payload) => {
  if (payload.booking) {
    const booking = await Booking.findById(payload.booking);

    if (!booking) {
      throw new ApiError(404, "Booking not found");
    }

    if (booking.client.toString() !== userId.toString()) {
      throw new ApiError(
        403,
        "You are not allowed to submit a complaint for this booking",
      );
    }
  }

  const complaint = await Complaint.create({
    user: userId,
    phone: payload.phone,
    title: payload.title,
    description: payload.description,
    booking: payload.booking ?? null,
    status: "pending",
    adminNotes: "",
  });

  return complaint;
};

export const getComplaints = async (user, query = {}) => {
  const { page, limit, skip } = getPagination(query);

  const filter = {};

  if (user.role === "client") {
    filter.user = user._id;
  }

  if (query.status) {
    filter.status = query.status;
  }

  const listQuery = Complaint.find(filter)
    .populate("user", "fullName email")
    .populate("booking", "bookingCode startDate endDate status")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  if (user.role === "client") {
    listQuery.select("-adminNotes");
  }

  const [complaints, total] = await Promise.all([
    listQuery.lean(),
    Complaint.countDocuments(filter),
  ]);

  return {
    complaints,
    pagination: getPaginationMeta(total, page, limit),
  };
};

export const getComplaintById = async (complaintId, user) => {
  const filter = { _id: complaintId };

  if (user.role === "client") {
    filter.user = user._id;
  }

  const detailQuery = Complaint.findOne(filter)
    .populate("user", "fullName email")
    .populate("booking", "bookingCode startDate endDate status");

  if (user.role === "client") {
    detailQuery.select("-adminNotes");
  }

  const complaint = await detailQuery;

  if (!complaint) {
    throw new ApiError(404, "Complaint not found");
  }

  return complaint;
};

export const updateComplaint = async (complaintId, payload) => {
  const complaint = await Complaint.findById(complaintId);

  if (!complaint) {
    throw new ApiError(404, "Complaint not found");
  }

  if (payload.status !== undefined && payload.status !== complaint.status) {
    const allowedNext = ALLOWED_STATUS_TRANSITIONS[complaint.status] || [];

    if (!allowedNext.includes(payload.status)) {
      throw new ApiError(
        400,
        `Invalid status transition from '${complaint.status}' to '${payload.status}'`,
      );
    }

    complaint.status = payload.status;
  }

  if (payload.adminNotes !== undefined) {
    complaint.adminNotes = payload.adminNotes;
  }

  await complaint.save();

  return complaint;
};

