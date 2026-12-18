import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";

import { env } from "./config/env.js";
import notFound from "./middlewares/not-found.js";
import errorHandler from "./middlewares/error-handler.js";
import apiRoutes from "./routes/index.js";
const app = express();

// Security headers
app.use(helmet());

// Allow frontend requests
const allowedOrigins = ["http://localhost:3000", "http://localhost:5173"];

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);

// Parse incoming JSON
app.use(express.json({ limit: "1mb" }));

// Parse form data
app.use(express.urlencoded({ extended: true }));

// HTTP request logging
app.use(morgan("dev"));
app.use("/api/v1", apiRoutes);
// Health check
app.get("/api/v1/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Spotly API is running",
    data: {
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
    },
  });
});

// 404 handler (must be after all routes)
app.use(notFound);

// Global error handler (must be last)
app.use(errorHandler);

export default app;
