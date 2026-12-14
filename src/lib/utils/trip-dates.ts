import type { Trip } from "@/types/trip";

function parseDateUtcMidnight(ymd: string): number {
  const parts = ymd.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return NaN;
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

/**
 * Returns number of whole days elapsed since trip.endDate.
 * Negative = trip hasn't ended yet (upcoming/ongoing); 0 = ends today; >7 = archived (>7 days past).
 */
export function getDaysSinceTripEnd(
  endDate: string,
  todayUtcMs?: number | null
): number {
  if (todayUtcMs == null) return 0;
  const endMs = parseDateUtcMidnight(endDate);
  if (Number.isNaN(endMs)) return 0;
  return Math.floor((todayUtcMs - endMs) / 86_400_000);
}

export function isTripActiveOrRecent(
  trip: Trip,
  todayUtcMs?: number | null
): boolean {
  return getDaysSinceTripEnd(trip.endDate, todayUtcMs) <= 7;
}

export function getTripTimelineStatus(
  trip: Trip,
  todayUtcMs?: number | null
): {
  kind: "upcoming" | "ongoing" | "recent" | "archived";
  label: string;
} {
  if (todayUtcMs == null) {
    return { kind: "ongoing", label: "กำลังโหลด..." };
  }
  const startMs = parseDateUtcMidnight(trip.startDate);
  const daysAfterEnd = getDaysSinceTripEnd(trip.endDate, todayUtcMs);

  if (!Number.isNaN(startMs) && todayUtcMs < startMs) {
    const daysUntil = Math.ceil((startMs - todayUtcMs) / 86_400_000);
    return { kind: "upcoming", label: `อีก ${daysUntil} วัน` };
  }
  if (!Number.isNaN(startMs) && todayUtcMs === startMs && daysAfterEnd <= 0) {
    return { kind: "ongoing", label: "เริ่มวันนี้! 🎉" };
  }
  if (daysAfterEnd <= 0) {
    return { kind: "ongoing", label: "กำลังเดินทาง ✨" };
  }
  if (daysAfterEnd <= 7) {
    return { kind: "recent", label: `จบแล้ว ${daysAfterEnd} วัน` };
  }
  return { kind: "archived", label: `ประวัติทริป (จบแล้ว ${daysAfterEnd} วัน)` };
}
