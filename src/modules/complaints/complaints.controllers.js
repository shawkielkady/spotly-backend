import asyncHandler from "../../utils/asyncHandler.js";
import ApiResponse from "../../utils/ApiResponse.js";
import {
  createComplaint,
  getComplaintById,
  getComplaints,
  updateComplaint,
} from "./complaints.service.js";

const formatComplaint = (complaint, role) => {
  const formatted = {
    id: complaint._id,
    user: complaint.user,
    phone: complaint.phone,
    title: complaint.title,
    description: complaint.description,
    booking: complaint.booking,
    status: complaint.status,
    created_at: complaint.createdAt,
    updated_at: complaint.updatedAt,
  };

  if (role === "admin") {
    formatted.adminNotes = complaint.adminNotes;
  }

  return formatted;
};

export const createComplaintController = asyncHandler(async (req, res) => {
  const complaint = await createComplaint(req.user._id, req.validated.body);

  res.status(201).json(
    new ApiResponse(201, "Complaint submitted successfully", {
      complaint: formatComplaint(complaint, req.user.role),
    }),
  );
});

export const getComplaintsController = asyncHandler(async (req, res) => {
  const { complaints, pagination } = await getComplaints(
    req.user,
    req.validated.query,
  );

  res.status(200).json(
    new ApiResponse(200, "Complaints retrieved successfully", {
      complaints: complaints.map((c) => formatComplaint(c, req.user.role)),
      pagination,
    }),
  );
});

export const getComplaintByIdController = asyncHandler(async (req, res) => {
  const complaint = await getComplaintById(
    req.validated.params.id,
    req.user,
  );

  res.status(200).json(
    new ApiResponse(200, "Complaint retrieved successfully", {
      complaint: formatComplaint(complaint, req.user.role),
    }),
  );
});

export const updateComplaintController = asyncHandler(async (req, res) => {
  const complaint = await updateComplaint(
    req.validated.params.id,
    req.validated.body,
  );

  res.status(200).json(
    new ApiResponse(200, "Complaint updated successfully", {
      complaint: formatComplaint(complaint, "admin"),
    }),
  );
});

