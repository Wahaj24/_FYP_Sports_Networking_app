import express from "express";
import { requireAuth } from "../middleware/auth.js";
import matchmaking from "./matchmaking.js";
import matches from "./matches.js";
import profiles from "./profiles.js";
import notifications from "./notifications.js";
import reviews from "./reviews.js";
import venues from "./venues.js";
import chat from "./chat.js";

const router = express.Router();

router.use(requireAuth);

router.use("/matchmaking", matchmaking);
router.use("/matches", matches);
router.use("/", profiles);
router.use("/", notifications);
router.use("/", reviews);
router.use("/", venues);
router.use("/", chat);

export default router;
