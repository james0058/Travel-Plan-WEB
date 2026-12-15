import type {
  PlaceExtraEntry,
  PlaceExtraInfoItem,
  PlaceExtraTopicKey,
} from "@/types/trip";

export interface PlaceExtraTopicMeta {
  key: Exclude<PlaceExtraTopicKey, "custom">;
  label: string;
  placeholder: string;
}

export const PLACE_EXTRA_TOPICS: PlaceExtraTopicMeta[] = [
  {
    key: "activity_ticket",
    label: "ราคาตั๋วเข้ากิจกรรม",
    placeholder: "เช่น ผู้ใหญ่ 350 บาท / เด็ก 200 บาท",
  },
  {
    key: "ride_ticket",
    label: "ราคาตั๋วเครื่องเล่น",
    placeholder: "เช่น บัตรรวมเครื่องเล่น 650 บาท",
  },
  {
    key: "promotion",
    label: "โปรโมชัน",
    placeholder: "เช่น มา 4 จ่าย 3 ถึงสิ้นเดือน",
  },
  {
    key: "menu_price",
    label: "เมนูแนะนำ",
    placeholder: "เช่น ข้าวซอย 85฿, ชาไทย 60฿",
  },
  {
    key: "hotel_booking",
    label: "ราคาที่พัก",
    placeholder: "เช่น คืนละ 2,400฿ / Booking #12345",
  },
  {
    key: "parking_transport",
    label: "ค่าจอดรถ",
    placeholder: "เช่น จอดฟรี 3 ชม. / นั่ง BTS ลงอโศก",
  },
  {
    key: "booking_link",
    label: "จองคิวล่วงหน้า",
    placeholder: "เช่น จองผ่าน Klook / LINE OA ก่อนไป",
  },
  {
    key: "eticket_link",
    label: "ตั๋วออนไลน์",
    placeholder: "เช่น หมายเหตุแสดงหน้างานหรือชื่อผู้จอง",
  },
  {
    key: "review_ref",
    label: "รีวิว",
    placeholder: "เช่น คลิปรีวิว / มุมถ่ายรูปแนะนำ",
  },
  {
    key: "open_hours",
    label: "เวลาเปิด-ปิด",
    placeholder: "เช่น 09:00 - 18:00 น. (หยุดวันจันทร์)",
  },
  {
    key: "contact_info",
    label: "ช่องทางติดต่อ",
    placeholder: "เช่น 081-234-5678 / FB: ร้าน...",
  },
];

export function getCanonicalTopicLabel(
  topicKey: PlaceExtraTopicKey,
  fallbackLabel?: string
): string {
  if (topicKey !== "custom") {
    const preset = PLACE_EXTRA_TOPICS.find((t) => t.key === topicKey);
    if (preset) return preset.label;
  }
  return fallbackLabel?.trim() || "รายละเอียดเพิ่มเติม";
}

export function getPlaceExtraEntries(item: PlaceExtraInfoItem): PlaceExtraEntry[] {
  if (Array.isArray(item.entries) && item.entries.length > 0) {
    return item.entries
      .map((e) => ({
        id: e.id,
        text: String(e.text || "").trim(),
        url: e.url ? String(e.url).trim() : undefined,
      }))
      .filter((e) => e.text.length > 0 || Boolean(e.url));
  }
  const text = String(item.value || "").trim();
  const url = item.url ? String(item.url).trim() : undefined;
  if (!text && !url) return [];
  return [{ id: `${item.id}_0`, text, url }];
}

export function looksLikeUrl(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  if (/^https?:\/\//i.test(s) || /^www\./i.test(s)) return true;
  return /^(?:maps\.app\.goo\.gl|goo\.gl|vt\.tiktok\.com|tiktok\.com|youtu\.be|youtube\.com|bit\.ly|facebook\.com|fb\.com|instagram\.com|line\.me|klook\.com|agoda\.com|booking\.com)\//i.test(
    s
  );
}

export function isValidHttpUrl(raw: string): boolean {
  const s = raw.trim();
  if (!s) return true;
  return /^https?:\/\/\S+/i.test(s);
}
