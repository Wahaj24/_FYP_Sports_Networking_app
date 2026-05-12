import { Router } from "express";
import { missingExternalEnv } from "../config/env";

const router = Router();

router.get("/", (_req, res) => {
  res.json({
    status: "ok",
    service: "sportsmatch-backend",
    timestamp: new Date().toISOString(),
    missingEnv: missingExternalEnv,
  });
});

export default router;
