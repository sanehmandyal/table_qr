import "dotenv/config";
import http from "node:http";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import mongoSanitize from "express-mongo-sanitize";

import { connectDB, isMongoConfigured } from "./config/db.js";
import { requireDb, verifySameOrigin } from "./middleware/auth.js";
import { initSocketServer } from "./sockets/index.js";

import authRoutes from "./routes/auth.js";
import adminRoutes from "./routes/admin.js";
import managerRoutes from "./routes/manager.js";
import staffRoutes from "./routes/staff.js";
import publicRoutes from "./routes/public.js";
import webhookRoutes from "./routes/webhooks.js";
import fileRoutes from "./routes/files.js";

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(
    cors({
      origin: (origin, cb) => {
        const allowed = process.env.CLIENT_URL || "http://localhost:5173";
        if (!origin || origin === allowed) return cb(null, true);
        if (
          process.env.NODE_ENV !== "production" &&
          /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(origin)
        ) {
          return cb(null, true);
        }
        cb(new Error("Not allowed by CORS"));
      },
      credentials: true,
    })
  );
  app.use(cookieParser());

  // Preserve raw body for Razorpay webhook HMAC verification
  app.use(
    express.json({
      limit: "2mb",
      verify: (req, _res, buf) => {
        if (req.originalUrl.startsWith("/api/webhooks")) {
          req.rawBody = buf.toString("utf8");
        }
      },
    })
  );

  // NoSQL injection protection
  app.use(mongoSanitize());

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, mongoConfigured: isMongoConfigured() });
  });

  // Webhooks (exempt from browser CSRF origin check, secured by HMAC)
  app.use("/api/webhooks", webhookRoutes);

  // CSRF same-origin protection for browser APIs
  app.use("/api", verifySameOrigin);

  app.use("/api/auth", requireDb, authRoutes);
  app.use("/api/admin", requireDb, adminRoutes);
  app.use("/api/manager", requireDb, managerRoutes);
  app.use("/api/staff", requireDb, staffRoutes);
  app.use("/api/public", requireDb, publicRoutes);
  app.use("/api/files", requireDb, fileRoutes);

  app.use((err, _req, res, _next) => {
    console.error("Unhandled server error:", err);
    res.status(err.status || 500).json({ error: err.message || "Internal server error" });
  });

  return app;
}

const isDirectRun = process.argv[1]?.endsWith("index.js");
if (isDirectRun) {
  process.on("unhandledRejection", (err) => {
    console.error("Unhandled Rejection (kept alive):", err?.message || err);
  });
  process.on("uncaughtException", (err) => {
    console.error("Uncaught Exception (kept alive):", err?.message || err);
  });

  const port = Number(process.env.PORT || 5000);
  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  connectDB()
    .then(() => console.log("Connected to MongoDB + GridFS"))
    .catch((err) => console.warn("MongoDB not connected yet:", err.message));

  httpServer.listen(port, () => {
    console.log(`TableTap MERN server listening on http://localhost:${port}`);
  });
}
