import { Router } from "express";
import { getSupabaseAdmin } from "../config/supabase";
import { requireAuth } from "../middleware/auth";
import { asyncHandler } from "../utils/async-handler";

type ProfileRow = {
  id: string;
  city?: string | null;
  favorite_sport?: string | null;
  skill_level?: string | null;
  rating?: number | null;
};

const router = Router();

function calculateCompatibility(currentProfile: ProfileRow | null, profile: ProfileRow) {
  let score = 35;

  if (currentProfile?.favorite_sport && currentProfile.favorite_sport === profile.favorite_sport) {
    score += 25;
  }

  if (
    currentProfile?.city &&
    profile.city &&
    currentProfile.city.toLowerCase() === profile.city.toLowerCase()
  ) {
    score += 15;
  }

  if (currentProfile?.skill_level && currentProfile.skill_level === profile.skill_level) {
    score += 15;
  }

  score += Math.min(10, Math.round(((profile.rating || 4.5) / 5) * 10));

  return Math.min(98, Math.max(45, score));
}

router.get(
  "/recommendations",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { sport, city, skillLevel } = req.query;
    const supabaseAdmin = getSupabaseAdmin();

    const { data: currentProfile, error: currentError } = await supabaseAdmin
      .from("profiles")
      .select("id, city, favorite_sport, skill_level")
      .eq("id", req.user!.id)
      .maybeSingle();

    if (currentError) return res.status(500).json({ error: currentError.message });

    let query = supabaseAdmin
      .from("profiles")
      .select("id, full_name, city, favorite_sport, skill_level, rating, total_matches, avatar_url")
      .neq("id", req.user!.id)
      .limit(50);

    if (typeof sport === "string") query = query.eq("favorite_sport", sport);
    if (typeof city === "string") query = query.eq("city", city);
    if (typeof skillLevel === "string") query = query.eq("skill_level", skillLevel);

    const { data, error } = await query;

    if (error) return res.status(500).json({ error: error.message });

    const recommendations = ((data || []) as ProfileRow[])
      .map((profile) => ({
        ...profile,
        compatibility: calculateCompatibility(currentProfile as ProfileRow | null, profile),
      }))
      .sort((a, b) => b.compatibility - a.compatibility);

    return res.json({ recommendations });
  })
);

export default router;
