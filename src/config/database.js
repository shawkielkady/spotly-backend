import dns from "node:dns";
import mongoose from "mongoose";
import { env } from "./env.js";

export const connectDB = async () => {
  try {
    if (env.NODE_ENV === "development") {
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
    }

    const connection = await mongoose.connect(env.MONGODB_URI);

    console.log(`MongoDB connected: ${connection.connection.host}`);
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    process.exit(1);
  }
};
