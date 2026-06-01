import type { AvailabilitySlot } from "@/types/matchmaking";

export type AvailabilityOverlap = "full" | "partial" | "none";
export type LegacyAvailabilityPreferences = string[];
export const MAX_AVAILABILITY_SLOTS = 14;
export type AvailabilitySource = {
  availability?: AvailabilitySlot[] | string | null;
  preferred_times?: LegacyAvailabilityPreferences | null;
};

type RawAvailabilitySlot = {
  day?: string;
  start?: string;
  end?: string;
  startTime?: string;
  endTime?: string;
};

export const AVAILABILITY_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export const AVAILABILITY_PRESETS: {
  key: "morning" | "evening" | "weekend";
  label: string;
  slots: AvailabilitySlot[];
}[] = [
  {
    key: "morning",
    label: "Morning",
    slots: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].map(
      (day) => ({
        day,
        start: "06:00",
        end: "10:00",
      })
    ),
  },
  {
    key: "evening",
    label: "Evening",
    slots: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].map(
      (day) => ({
        day,
        start: "18:00",
        end: "21:00",
      })
    ),
  },
  {
    key: "weekend",
    label: "Weekend",
    slots: ["Saturday", "Sunday"].map((day) => ({
      day,
      start: "09:00",
      end: "18:00",
    })),
  },
];

export function createEmptyAvailabilitySlot(): AvailabilitySlot {
  return {
    day: "Monday",
    start: "18:00",
    end: "21:00",
  };
}

export function sanitizeAvailabilitySlots(
  slots: AvailabilitySlot[] | null | undefined
): AvailabilitySlot[] {
  const normalized = (slots ?? [])
    .map(normalizeAvailabilitySlot)
    .filter((slot): slot is AvailabilitySlot => slot !== null);

  return dedupeSlots(normalized).slice(0, MAX_AVAILABILITY_SLOTS);
}

export function validateAvailabilitySlots(
  slots: AvailabilitySlot[] | null | undefined
): string | null {
  if (!slots || slots.length === 0) return null;
  if (slots.length > MAX_AVAILABILITY_SLOTS) {
    return `Please keep availability to ${MAX_AVAILABILITY_SLOTS} slots or fewer.`;
  }

  for (const slot of slots) {
    const normalized = normalizeAvailabilitySlot(slot);
    if (!normalized) {
      return "Please use valid availability times in HH:mm format, and make sure end time is after start time.";
    }
  }

  return null;
}

export function calculateAvailabilityOverlap(
  userSlots: AvailabilitySlot[] | string | null | undefined,
  candidateSlots: AvailabilitySlot[] | string | null | undefined
): AvailabilityOverlap {
  const userParsed = parseAvailabilitySlots(userSlots);
  const candidateParsed = parseAvailabilitySlots(candidateSlots);

  if (userParsed.length === 0 || candidateParsed.length === 0) {
    return "none";
  }

  let overlapCount = 0;
  for (const userSlot of userParsed) {
    const hasOverlap = candidateParsed.some(
      (candidateSlot) =>
        normalizeDay(candidateSlot.day) === normalizeDay(userSlot.day) &&
        timeRangesOverlap(userSlot.start, userSlot.end, candidateSlot.start, candidateSlot.end)
    );

    if (hasOverlap) {
      overlapCount += 1;
    }
  }

  if (overlapCount === 0) return "none";

  const minSlotCount = Math.min(userParsed.length, candidateParsed.length);
  return overlapCount >= minSlotCount ? "full" : "partial";
}

export function getAvailabilityScore(overlap: AvailabilityOverlap): number {
  switch (overlap) {
    case "full":
      return 10;
    case "partial":
      return 5;
    case "none":
    default:
      return 0;
  }
}

export function parseAvailabilitySlots(
  data: AvailabilitySlot[] | string | null | undefined
): AvailabilitySlot[] {
  if (!data) return [];

  const rawSlots = Array.isArray(data) ? data : safeParseAvailabilityJson(data);
  const normalized = rawSlots
    .map(normalizeAvailabilitySlot)
    .filter((slot): slot is AvailabilitySlot => slot !== null);

  return dedupeSlots(normalized);
}

export function resolveAvailabilitySlots(
  source: AvailabilitySource | null | undefined
): AvailabilitySlot[] {
  if (!source) return [];

  const parsedAvailability = parseAvailabilitySlots(source.availability);
  if (parsedAvailability.length > 0) {
    return parsedAvailability;
  }

  return parseLegacyAvailabilityPreferences(source.preferred_times);
}

export function parseLegacyAvailabilityPreferences(
  preferredTimes: LegacyAvailabilityPreferences | null | undefined
): AvailabilitySlot[] {
  if (!preferredTimes || preferredTimes.length === 0) return [];

  const expanded = preferredTimes.flatMap((value) => {
    const trimmed = value.trim();
    if (!trimmed) return [];

    if (trimmed.startsWith("slot|")) {
      const [, day, start, end] = trimmed.split("|");
      const slot = normalizeAvailabilitySlot({ day, start, end });
      return slot ? [slot] : [];
    }

    const preset = AVAILABILITY_PRESETS.find(
      (item) => item.label.toLowerCase() === trimmed.toLowerCase()
    );
    if (preset) return preset.slots;

    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .map(normalizeAvailabilitySlot)
          .filter((slot): slot is AvailabilitySlot => slot !== null);
      }
    } catch {
      // Ignore unrecognized legacy values.
    }

    return [];
  });

  return dedupeSlots(expanded);
}

export function serializeAvailabilityToLegacyPreferences(
  slots: AvailabilitySlot[] | null | undefined
): LegacyAvailabilityPreferences {
  return dedupeSlots(slots ?? []).map(
    (slot) => `slot|${slot.day}|${slot.start}|${slot.end}`
  );
}

export function buildAvailabilityPersistencePayload(
  slots: AvailabilitySlot[] | null | undefined
): {
  availability?: AvailabilitySlot[];
} {
  if (slots === undefined) {
    return {};
  }

  const sanitized = sanitizeAvailabilitySlots(slots);
  // Only persist to the 'availability' jsonb column.
  // The 'preferred_times' column does not exist in the schema.
  return {
    availability: sanitized,
  };
}

export function isAvailabilityColumnMissingError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;

  const message =
    "message" in error && typeof error.message === "string"
      ? error.message.toLowerCase()
      : "";

  return (
    (message.includes("availability") || message.includes("preferred_times")) &&
    (message.includes("schema cache") ||
      message.includes("could not find the") ||
      message.includes("column"))
  );
}

export function isSchemaColumnMissingError(
  error: unknown,
  columnName: string
): boolean {
  if (!error || typeof error !== "object") return false;

  const message =
    "message" in error && typeof error.message === "string"
      ? error.message.toLowerCase()
      : "";

  const code =
    "code" in error && (typeof error.code === "string" || typeof error.code === "number")
      ? String(error.code)
      : "";

  const normalized = columnName.toLowerCase();
  return (
    code === "PGRST204" ||
    code === "42703" ||
    message.includes(`could not find the '${normalized}' column`) ||
    message.includes(`could not find the \"${normalized}\" column`) ||
    message.includes(`could not find the '${normalized}' column of 'profiles'`) ||
    message.includes(`could not find the \"${normalized}\" column of 'profiles'`) ||
    message.includes(`column "${normalized}" does not exist`) ||
    message.includes(`column '${normalized}' does not exist`) ||
    (message.includes("schema cache") && message.includes(normalized))
  );
}

export function applyAvailabilityPreset(
  existing: AvailabilitySlot[],
  presetKey: "morning" | "evening" | "weekend"
): AvailabilitySlot[] {
  const preset = AVAILABILITY_PRESETS.find((item) => item.key === presetKey);
  if (!preset) return existing;
  return dedupeSlots([...existing, ...preset.slots]);
}

function safeParseAvailabilityJson(data: string): RawAvailabilitySlot[] {
  try {
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalizeAvailabilitySlot(slot: RawAvailabilitySlot): AvailabilitySlot | null {
  const day = normalizeDayLabel(slot.day);
  const start = normalizeTime(slot.start ?? slot.startTime);
  const end = normalizeTime(slot.end ?? slot.endTime);

  if (!day || !start || !end) return null;
  if (toMinutes(start) >= toMinutes(end)) return null;

  return { day, start, end };
}

function normalizeDay(day: string): string {
  return day.trim().toLowerCase();
}

function normalizeDayLabel(day: string | undefined): string | null {
  if (!day) return null;
  const match = AVAILABILITY_DAYS.find(
    (item) => item.toLowerCase() === day.trim().toLowerCase()
  );
  return match ?? null;
}

function normalizeTime(time: string | undefined): string | null {
  if (!time) return null;
  const match = time.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function timeRangesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const aStart = toMinutes(startA);
  const aEnd = toMinutes(endA);
  const bStart = toMinutes(startB);
  const bEnd = toMinutes(endB);
  return aStart < bEnd && bStart < aEnd;
}

function dedupeSlots(slots: AvailabilitySlot[]): AvailabilitySlot[] {
  const seen = new Set<string>();
  return slots.filter((slot) => {
    const key = `${slot.day}|${slot.start}|${slot.end}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
