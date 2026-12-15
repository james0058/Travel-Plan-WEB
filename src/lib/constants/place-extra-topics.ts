import type { PlaceExtraTopicKey } from "@/types/trip";

export interface PlaceExtraTopicMeta {
  key: Exclude<PlaceExtraTopicKey, "custom">;
  emoji: string;
  label: string;
  placeholder: string;
}

export const PLACE_EXTRA_TOPICS: PlaceExtraTopicMeta[] = [
  {
    key: "activity_ticket",
    emoji: "🎟️",
    label: "ราคาตั๋วเข้ากิจกรรม",
    placeholder: "เช่น ผู้ใหญ่ 350 บาท / เด็ก 200 บาท",
  },
  {
    key: "ride_ticket",
    emoji: "🎢",
    label: "ราคาตั๋วเครื่องเล่น",
    placeholder: "เช่น บัตรรวมเครื่องเล่น 650 บาท",
  },
  {
    key: "promotion",
    emoji: "🏷️",
    label: "โปรโมชัน",
    placeholder: "เช่น มา 4 จ่าย 3 ถึงสิ้นเดือน",
  },
  {
    key: "menu_price",
    emoji: "🍽️",
    label: "เมนูแนะนำ / ราคาอาหาร",
    placeholder: "เช่น ข้าวซอย 85฿, ชาไทย 60฿",
  },
  {
    key: "hotel_booking",
    emoji: "🏨",
    label: "ราคาที่พัก / เลขบุ๊กกิ้ง",
    placeholder: "เช่น คืนละ 2,400฿ / Booking #12345",
  },
  {
    key: "parking_transport",
    emoji: "🚗",
    label: "ค่าจอดรถ / ค่าเดินทาง",
    placeholder: "เช่น จอดฟรี 3 ชม. / นั่ง BTS ลงอโศก",
  },
  {
    key: "booking_link",
    emoji: "📲",
    label: "ลิงก์จองคิว / ซื้อตั๋วล่วงหน้า",
    placeholder: "เช่น จองผ่าน Klook / LINE OA ก่อนไป",
  },
  {
    key: "eticket_link",
    emoji: "🧾",
    label: "ลิงก์ตั๋ว / E-Ticket / ใบจอง",
    placeholder: "เช่น วางลิงก์ตั๋วหรือหมายเหตุแสดงหน้างาน",
  },
  {
    key: "review_ref",
    emoji: "📸",
    label: "รีวิว / รูปภาพอ้างอิง",
    placeholder: "เช่น คลิปรีวิว TikTok / IG / มุมถ่ายรูป",
  },
  {
    key: "open_hours",
    emoji: "⏰",
    label: "เวลาเปิด-ปิด / วันหยุด",
    placeholder: "เช่น 09:00 - 18:00 น. (หยุดวันจันทร์)",
  },
  {
    key: "contact_info",
    emoji: "📞",
    label: "เบอร์โทร / ช่องทางติดต่อ",
    placeholder: "เช่น 081-234-5678 / FB: ร้าน...",
  },
];

export function getTopicEmoji(topicKey: PlaceExtraTopicKey): string {
  const found = PLACE_EXTRA_TOPICS.find((t) => t.key === topicKey);
  return found ? found.emoji : "✨";
}
