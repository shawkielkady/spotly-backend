import ApiError from "../utils/ApiError.js";

const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || "Internal Server Error";
  let errors = err.errors || [];

  // Mongoose Validation Error
  if (err.name === "ValidationError") {
    statusCode = 400;
    message = "Validation failed";

    errors = Object.values(err.errors).map((error) => ({
      field: error.path,
      message: error.message,
    }));
  }

  // MongoDB Duplicate Key Error
  if (err.code === 11000) {
    statusCode = 409;

    const field = Object.keys(err.keyValue || {})[0];

    message = field ? `${field} already exists` : "Duplicate value";
  }

  // Invalid MongoDB ObjectId
  if (err.name === "CastError") {
    statusCode = 400;
    message = "Invalid resource ID";
  }

  // Multer File Upload Error
  if (err.name === "MulterError") {
    statusCode = 400;
    message = err.message;
  }

  // Hide internal errors in production
  if (statusCode === 500) {
    message = "Internal Server Error";
    errors = [];
  }

  if (process.env.NODE_ENV !== "production") {
    console.error(err);
  }

  const response = {
    success: false,
    statusCode,
    message,
    errors,
  };

  res.status(statusCode).json(response);
};

export default errorHandler;
