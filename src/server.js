import app from "./app.js";
import { env } from "./config/env.js";
import { connectDB } from "./config/database.js";

const startServer = async () => {
  await connectDB();

  app.listen(env.PORT, () => {
    console.log(`Spotly API running on http://localhost:${env.PORT}`);
    console.log(`Environment: ${env.NODE_ENV}`);
  });
};

startServer();
