import type { ActivityLogAction } from "@/types/trip";

export const MAX_ACTIVITY_LOGS_PER_USER = 1000;

export type ActivityFilterGroup =
  | "all"
  | "auth"
  | "access"
  | "security"
  | "trip"
  | "place"
  | "expense"
  | "member"
  | "packing"
  | "admin";

export interface ActivityBadgeMeta {
  label: string;
  emoji: string;
  group: Exclude<ActivityFilterGroup, "all">;
  bg: string;
  text: string;
}

export const LOG_BADGE: Record<ActivityLogAction, ActivityBadgeMeta> = {
  login: {
    label: "เข้าสู่ระบบ",
    emoji: "🔑",
    group: "auth",
    bg: "bg-[#D6EEFF]",
    text: "text-[#075985]",
  },
  page_view: {
    label: "เปิดหน้าเว็บ",
    emoji: "🌐",
    group: "access",
    bg: "bg-[#E0F2FE]",
    text: "text-[#0369A1]",
  },
  api_access: {
    label: "เรียก API",
    emoji: "🔌",
    group: "access",
    bg: "bg-[#F3E8FF]",
    text: "text-[#6B21A8]",
  },
  security_alert: {
    label: "เตือนบุกรุก",
    emoji: "🚨",
    group: "security",
    bg: "bg-[#FEE2E2]",
    text: "text-[#991B1B]",
  },
  create_trip: {
    label: "สร้างทริป",
    emoji: "🗺️",
    group: "trip",
    bg: "bg-[#FFF3B0]",
    text: "text-[#7A5400]",
  },
  edit_trip: {
    label: "แก้ไขทริป",
    emoji: "✏️",
    group: "trip",
    bg: "bg-[#FEF3C7]",
    text: "text-[#92400E]",
  },
  delete_trip: {
    label: "ลบทริป",
    emoji: "🗑️",
    group: "trip",
    bg: "bg-[#FFE3EC]",
    text: "text-[#9D2B54]",
  },
  add_place: {
    label: "เพิ่มสถานที่",
    emoji: "📍",
    group: "place",
    bg: "bg-[#D8F8E8]",
    text: "text-[#166534]",
  },
  update_place: {
    label: "แก้ไขสถานที่",
    emoji: "🛠️",
    group: "place",
    bg: "bg-[#E0F2FE]",
    text: "text-[#075985]",
  },
  delete_place: {
    label: "ลบสถานที่",
    emoji: "🧹",
    group: "place",
    bg: "bg-[#FFE3EC]",
    text: "text-[#9D2B54]",
  },
  vote_place: {
    label: "กดหัวใจ",
    emoji: "💖",
    group: "place",
    bg: "bg-[#FCE7F3]",
    text: "text-[#9D174D]",
  },
  join_request: {
    label: "ขอเข้าทริป",
    emoji: "🙋",
    group: "member",
    bg: "bg-[#EDE2FF]",
    text: "text-[#5B328A]",
  },
  approve_member: {
    label: "อนุมัติสมาชิก",
    emoji: "✅",
    group: "member",
    bg: "bg-[#D8F8E8]",
    text: "text-[#166534]",
  },
  invite_member: {
    label: "ส่งคำเชิญ",
    emoji: "💌",
    group: "member",
    bg: "bg-[#FCE7F3]",
    text: "text-[#9D174D]",
  },
  member_role: {
    label: "สิทธิ์สมาชิก",
    emoji: "👑",
    group: "member",
    bg: "bg-[#EDE2FF]",
    text: "text-[#5B328A]",
  },
  add_expense: {
    label: "สร้างบิล",
    emoji: "🧾",
    group: "expense",
    bg: "bg-[#FFEDD5]",
    text: "text-[#9A3412]",
  },
  update_expense: {
    label: "แก้ไขบิล",
    emoji: "💰",
    group: "expense",
    bg: "bg-[#FEF3C7]",
    text: "text-[#92400E]",
  },
  settle_expense: {
    label: "แจ้งจ่ายบิล",
    emoji: "💸",
    group: "expense",
    bg: "bg-[#D8F8E8]",
    text: "text-[#166534]",
  },
  delete_expense: {
    label: "ลบบิล",
    emoji: "🧾",
    group: "expense",
    bg: "bg-[#FFE3EC]",
    text: "text-[#9D2B54]",
  },
  add_packing: {
    label: "เพิ่มของเตรียม",
    emoji: "🎒",
    group: "packing",
    bg: "bg-[#E0E7FF]",
    text: "text-[#3730A3]",
  },
  toggle_packing: {
    label: "เช็กของเตรียม",
    emoji: "☑️",
    group: "packing",
    bg: "bg-[#D8F8E8]",
    text: "text-[#166534]",
  },
  delete_packing: {
    label: "ลบของเตรียม",
    emoji: "🧺",
    group: "packing",
    bg: "bg-[#FFE3EC]",
    text: "text-[#9D2B54]",
  },
  account_status: {
    label: "สถานะบัญชี",
    emoji: "🛡️",
    group: "admin",
    bg: "bg-[#FFE3EC]",
    text: "text-[#9D2B54]",
  },
};

export function getLogBadge(action: string): ActivityBadgeMeta {
  return (
    LOG_BADGE[action as ActivityLogAction] || {
      label: action,
      emoji: "📝",
      group: "trip",
      bg: "bg-[#F1E8F6]",
      text: "text-[#4A3B52]",
    }
  );
}

export const ACTIVITY_FILTER_OPTIONS: Array<{
  key: ActivityFilterGroup;
  label: string;
}> = [
  { key: "all", label: "ทั้งหมด" },
  { key: "auth", label: "เข้าสู่ระบบ" },
  { key: "access", label: "URL & IP" },
  { key: "security", label: "บุกรุก/401-403" },
  { key: "trip", label: "ทริป" },
  { key: "place", label: "สถานที่" },
  { key: "expense", label: "บิล/งบ" },
  { key: "member", label: "สมาชิก" },
  { key: "packing", label: "ของเตรียม" },
  { key: "admin", label: "แอดมิน" },
];

const ADMIN_TIMESTAMP_FORMATTER = new Intl.DateTimeFormat("th-TH", {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const adminTimestampCache = new Map<string, string>();

export function formatAdminTimestamp(iso?: string | null): string {
  if (!iso) return "-";
  const cached = adminTimestampCache.get(iso);
  if (cached !== undefined) return cached;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const formatted = ADMIN_TIMESTAMP_FORMATTER.format(d);
  if (adminTimestampCache.size >= 2000) {
    adminTimestampCache.clear();
  }
  adminTimestampCache.set(iso, formatted);
  return formatted;
}
