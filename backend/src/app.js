import express from "express";
import cors from "cors";
import apiRouter from "./routes/api.js";
import { CORS_ORIGIN } from "./config.js";
import { sendError } from "./utils/http.js";

const app = express();

app.use(
  cors({
    origin: CORS_ORIGIN,
  })
);

app.use(express.json({ limit: "1mb" }));

app.get("/health", (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.use("/api", apiRouter);

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const message = err?.message || "Unexpected server error";
  return sendError(res, 500, message);
});

export default app;
