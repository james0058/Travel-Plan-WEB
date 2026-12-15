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

const THAI_WEEKDAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."] as const;
const THAI_MONTHS = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
] as const;

export function formatTripDayDate(
  startDate: string,
  dayNumber: number,
  opts?: { withWeekday?: boolean; withYear?: boolean }
): string {
  const startMs = parseDateUtcMidnight(startDate);
  if (Number.isNaN(startMs) || !Number.isFinite(dayNumber) || dayNumber < 1) {
    return "";
  }
  const d = new Date(startMs + (Math.floor(dayNumber) - 1) * 86_400_000);
  const wd = THAI_WEEKDAYS[d.getUTCDay()];
  const day = d.getUTCDate();
  const mon = THAI_MONTHS[d.getUTCMonth()];
  const beYear = d.getUTCFullYear() + 543;
  const parts: string[] = [];
  if (opts?.withWeekday) parts.push(wd);
  parts.push(`${day} ${mon}`);
  if (opts?.withYear) parts.push(String(beYear));
  return parts.join(" ");
}
