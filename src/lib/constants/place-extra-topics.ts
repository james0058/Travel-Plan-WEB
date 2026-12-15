import type { PlaceExtraTopicKey } from "@/types/trip";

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
    placeholder: "เช่น วางลิงก์ตั๋วหรือหมายเหตุแสดงหน้างาน",
  },
  {
    key: "review_ref",
    label: "รีวิว",
    placeholder: "เช่น คลิปรีวิว TikTok / IG / มุมถ่ายรูป",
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
