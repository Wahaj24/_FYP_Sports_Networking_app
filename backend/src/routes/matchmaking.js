import express from "express";
import { asyncHandler, sendData, sendError } from "../utils/http.js";
import { explainWithAi } from "../services/aiService.js";

const router = express.Router();

function normalizeQueryValue(value) {
  if (!value) return "";
  if (Array.isArray(value)) return value[0] || "";
  return String(value);
}

router.get(
  "/players",
  asyncHandler(async (req, res) => {
    const sport = normalizeQueryValue(req.query.sport);
    const city = normalizeQueryValue(req.query.city);
    const skillLevel = normalizeQueryValue(req.query.skillLevel);
    const ai = normalizeQueryValue(req.query.ai);

    const { data: currentUser, error: currentError } = await req.supabase
      .from("profiles")
      .select("*")
      .eq("id", req.user.id)
      .single();

    if (currentError || !currentUser) {
      return sendError(res, 500, "Failed to load current profile", currentError);
    }

    let query = req.supabase
      .from("profiles")
      .select("*")
      .neq("id", req.user.id)
      .limit(30);

    if (sport) query = query.eq("favorite_sport", sport);
    if (city) query = query.ilike("city", `%${city}%`);
    if (skillLevel) query = query.eq("skill_level", skillLevel);

    const { data: players, error } = await query;
    if (error || !players) {
      return sendError(res, 500, "Failed to fetch players", error);
    }

    const recommendations = players.map((p) => {
      let score = 10;
      const reasons = ["Base matching"];

      if (currentUser?.favorite_sport === p.favorite_sport) {
        score += 40;
        reasons.push(`Plays ${p.favorite_sport}`);
      }
      if (
        currentUser?.city &&
        p.city &&
        currentUser.city.toLowerCase() === p.city.toLowerCase()
      ) {
        score += 25;
        reasons.push(`In ${p.city}`);
      }
      if (currentUser?.skill_level === p.skill_level) {
        score += 20;
        reasons.push(`${p.skill_level} level`);
      }

      const ratingBonus = Math.round(((p.rating || 4.5) / 5) * 5);
      score += ratingBonus;
      if (ratingBonus > 3) reasons.push("Top rated");

      return {
        ...p,
        match_score: score,
        explanation: `Match Score ${score}%: ${reasons.join(", ")}.`,
      };
    });

    recommendations.sort((a, b) => b.match_score - a.match_score);

    const top3 = recommendations.slice(0, 3);
    let aiResult = { text: null, provider: "heuristic" };

    if (top3.length > 0 && ai !== "false") {
      aiResult = await explainWithAi({
        supabase: req.supabase,
        systemInstruction:
          "You are an expert sports scout. Generate a one-sentence punchy explanation why this player is a good match for the user. Mention sport, skill level, or location.",
        prompt: `User: ${currentUser.full_name}, Sport: ${currentUser.favorite_sport}, Skill: ${currentUser.skill_level}, City: ${currentUser.city}. Match: ${top3
          .map(
            (p) => `${p.full_name} (${p.favorite_sport}, ${p.skill_level}, ${p.city})`
          )
          .join("; ")}`,
      });

      if (aiResult.text) {
        const lines = aiResult.text.split("\n").filter((line) => line.trim());
        top3.forEach((p, index) => {
          if (lines[index]) p.explanation = lines[index];
          else if (index === 0) p.explanation = aiResult.text;
        });
      }
    }

    return sendData(res, {
      recommendations,
      ai_enhanced: Boolean(aiResult.text),
      provider: aiResult.provider,
    });
  })
);

router.get(
  "/matches",
  asyncHandler(async (req, res) => {
    const sport = normalizeQueryValue(req.query.sport);
    const city = normalizeQueryValue(req.query.city);
    const skillLevel = normalizeQueryValue(req.query.skillLevel);
    const date = normalizeQueryValue(req.query.date);
    const ai = normalizeQueryValue(req.query.ai);

    const { data: currentUser, error: currentError } = await req.supabase
      .from("profiles")
      .select("*")
      .eq("id", req.user.id)
      .single();

    if (currentError || !currentUser) {
      return sendError(res, 500, "Failed to load current profile", currentError);
    }

    let query = req.supabase
      .from("matches")
      .select("*")
      .eq("status", "open")
      .gte("scheduled_at", new Date().toISOString())
      .neq("host_user_id", req.user.id)
      .limit(30);

    if (sport) query = query.eq("sport", sport);
    if (city) query = query.ilike("location", `%${city}%`);
    if (skillLevel) query = query.eq("level", skillLevel);

    if (date) {
      const start = new Date(date);
      start.setHours(0, 0, 0, 0);
      const end = new Date(date);
      end.setHours(23, 59, 59, 999);
      query = query
        .gte("scheduled_at", start.toISOString())
        .lte("scheduled_at", end.toISOString());
    }

    const { data: matches, error } = await query;
    if (error || !matches) {
      return sendError(res, 500, "Failed to fetch matches", error);
    }

    const recommendations = matches.map((m) => {
      let score = 10;
      const reasons = ["Base matching"];

      if (currentUser?.favorite_sport === m.sport) {
        score += 40;
        reasons.push(`Same sport (${m.sport})`);
      }
      if (
        currentUser?.city &&
        m.location &&
        m.location.toLowerCase().includes(currentUser.city.toLowerCase())
      ) {
        score += 25;
        reasons.push("Nearby location");
      }
      if (currentUser?.skill_level === m.level) {
        score += 20;
        reasons.push(`${m.level} level`);
      }
      if (m.current_players < m.max_players) {
        score += 10;
        reasons.push("Available slots");
      }

      return {
        ...m,
        match_score: score,
        explanation: `Match Score ${score}%: ${reasons.join(", ")}.`,
      };
    });

    recommendations.sort((a, b) => b.match_score - a.match_score);

    let aiResult = { text: null, provider: "heuristic" };
    if (recommendations.length > 0 && ai !== "false") {
      const topMatch = recommendations[0];
      aiResult = await explainWithAi({
        supabase: req.supabase,
        systemInstruction:
          "Explain why this match is perfect for the user in 10 words or less.",
        prompt: `User: ${currentUser.favorite_sport} (${currentUser.skill_level}) in ${currentUser.city}. Match: ${topMatch.sport} at ${topMatch.location} (${topMatch.level}).`,
      });

      if (aiResult.text) {
        topMatch.explanation = aiResult.text;
      }
    }

    return sendData(res, {
      recommendations,
      ai_enhanced: Boolean(aiResult.text),
      provider: aiResult.provider,
    });
  })
);

export default router;
