/**
 * utils/distance.ts — Haversine distance calculation for matchmaking
 *
 * Provides geographic distance computation between two coordinate pairs
 * and converts distance into a 0–15 point matchmaking score.
 *
 * Null-safe: returns null distance and 0 score if any coordinate is missing.
 */

const EARTH_RADIUS_KM = 6371;

/**
 * Convert degrees to radians.
 */
function toRadians(degrees: number): number {
  return degrees * (Math.PI / 180);
}

/**
 * Calculate the great-circle distance between two geographic points
 * using the Haversine formula.
 *
 * @param lat1 - Latitude of point 1 (degrees)
 * @param lon1 - Longitude of point 1 (degrees)
 * @param lat2 - Latitude of point 2 (degrees)
 * @param lon2 - Longitude of point 2 (degrees)
 * @returns Distance in kilometers
 */
export function haversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS_KM * c;
}

/**
 * Calculate the distance between two users, handling null coordinates gracefully.
 *
 * @returns `{ distanceKm, distanceScore }` — distanceKm is null if coordinates are missing
 */
export function calculateDistanceResult(
  userLat: number | null | undefined,
  userLon: number | null | undefined,
  candidateLat: number | null | undefined,
  candidateLon: number | null | undefined
): { distanceKm: number | null; distanceScore: number } {
  // If any coordinate is missing, cannot compute distance
  if (
    userLat == null ||
    userLon == null ||
    candidateLat == null ||
    candidateLon == null
  ) {
    return { distanceKm: null, distanceScore: 0 };
  }

  const distanceKm = haversineDistance(userLat, userLon, candidateLat, candidateLon);
  const distanceScore = getDistanceScore(distanceKm);

  return { distanceKm: Math.round(distanceKm * 10) / 10, distanceScore };
}

/**
 * Convert a distance in km to a matchmaking score (0–15 points).
 *
 * Scoring:
 * - 0–5 km:   15 points
 * - 5–10 km:  10 points
 * - 10–20 km:  5 points
 * - 20+ km:    0 points
 *
 * @param distanceKm - Distance in km, or null if unavailable
 * @returns Score between 0 and 15
 */
export function getDistanceScore(distanceKm: number | null): number {
  if (distanceKm == null) return 0;
  if (distanceKm <= 5) return 15;
  if (distanceKm <= 10) return 10;
  if (distanceKm <= 20) return 5;
  return 0;
}
