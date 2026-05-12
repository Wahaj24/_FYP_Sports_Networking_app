import cors from "cors";
import express from "express";
import { env } from "./config/env";
import aiRoutes from "./routes/ai";
import bookingRoutes from "./routes/bookings";
import chatRoutes from "./routes/chat";
import healthRoutes from "./routes/health";
import invitationRoutes from "./routes/invitations";
import matchmakingRoutes from "./routes/matchmaking";
import matchRoutes from "./routes/matches";
import profileRoutes from "./routes/profiles";
import reviewRoutes from "./routes/reviews";
import venueRoutes from "./routes/venues";
import { errorHandler, notFoundHandler } from "./middleware/error-handler";

export function createApp() {
  const app = express();
  const allowedOrigins = env.CORS_ORIGIN?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        const isLocalDevOrigin =
          env.NODE_ENV === "development" &&
          !!origin &&
          /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);

        if (!origin || !allowedOrigins?.length || allowedOrigins.includes(origin) || isLocalDevOrigin) {
          callback(null, true);
          return;
        }

        callback(new Error("Origin is not allowed by CORS"));
      },
    })
  );
  app.use(express.json());

  app.get("/", (_req, res) => {
    res.json({
      status: "ok",
      service: "sportsmatch-backend",
      health: "/api/health",
    });
  });

  app.use("/api/health", healthRoutes);
  app.use("/api/ai", aiRoutes);
  app.use("/api/profile", profileRoutes);
  app.use("/api/matchmaking", matchmakingRoutes);
  app.use("/api/matches", matchRoutes);
  app.use("/api/venues", venueRoutes);
  app.use("/api/venue-bookings", bookingRoutes);
  app.use("/api/chat", chatRoutes);
  app.use("/api/invitations", invitationRoutes);
  app.use("/api/reviews", reviewRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
