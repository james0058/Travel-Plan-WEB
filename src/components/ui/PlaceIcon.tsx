"use client";

import React from "react";
import type { PlaceCategory } from "@/types/trip";

export type PlaceCustomIconId =
  | "cafe"
  | "stay"
  | "nature"
  | "food"
  | "shopping"
  | "photo"
  | "culture"
  | "transport"
  | "activity"
  | "coffee"
  | "boba"
  | "cake"
  | "croissant"
  | "pizza"
  | "cocktail"
  | "icecream"
  | "camp"
  | "mountain"
  | "beach"
  | "wave"
  | "sakura"
  | "onsen"
  | "hotel"
  | "plane"
  | "car"
  | "bike"
  | "paw"
  | "heart";

export interface PlaceCustomIconMeta {
  id: PlaceCustomIconId;
  label: string;
  legacyEmoji: string;
}

export const PLACE_CUSTOM_ICONS: PlaceCustomIconMeta[] = [
  // 9 core category icons
  { id: "cafe", label: "คาเฟ่ / คัพเค้ก", legacyEmoji: "🧁" },
  { id: "stay", label: "ที่พัก / บ้านพัก", legacyEmoji: "🏡" },
  { id: "nature", label: "ธรรมชาติ / ใบไม้", legacyEmoji: "🌿" },
  { id: "food", label: "ร้านอาหาร / ราเมน", legacyEmoji: "🍜" },
  { id: "shopping", label: "ช้อปปิ้ง / ถุง", legacyEmoji: "🛍️" },
  { id: "photo", label: "จุดถ่ายรูป / กล้อง", legacyEmoji: "📸" },
  { id: "culture", label: "วัด / โทริอิ", legacyEmoji: "⛩️" },
  { id: "transport", label: "รถไฟ / เดินทาง", legacyEmoji: "🚄" },
  { id: "activity", label: "สวนสนุก / ชิงช้า", legacyEmoji: "🎡" },
  // 19 extra custom travel icons
  { id: "coffee", label: "กาแฟ / ลาเต้", legacyEmoji: "☕" },
  { id: "boba", label: "ชานมไข่มุก", legacyEmoji: "🧋" },
  { id: "cake", label: "เค้ก / ของหวาน", legacyEmoji: "🍰" },
  { id: "croissant", label: "ครัวซองต์ / เบเกอรี่", legacyEmoji: "🥐" },
  { id: "pizza", label: "พิซซ่า", legacyEmoji: "🍕" },
  { id: "cocktail", label: "เครื่องดื่ม / บาร์", legacyEmoji: "🍹" },
  { id: "icecream", label: "ไอศกรีม", legacyEmoji: "🍦" },
  { id: "camp", label: "แคมป์ปิ้ง / เต็นท์", legacyEmoji: "🏕️" },
  { id: "mountain", label: "ภูเขา / วิว", legacyEmoji: "🏔️" },
  { id: "beach", label: "ชายหาด / ร่ม", legacyEmoji: "🏖️" },
  { id: "wave", label: "ทะเล / คลื่น", legacyEmoji: "🌊" },
  { id: "sakura", label: "ซากุระ / ดอกไม้", legacyEmoji: "🌸" },
  { id: "onsen", label: "ออนเซ็น / น้ำพุร้อน", legacyEmoji: "♨️" },
  { id: "hotel", label: "โรงแรม / รีสอร์ท", legacyEmoji: "🏨" },
  { id: "plane", label: "เครื่องบิน / สนามบิน", legacyEmoji: "✈️" },
  { id: "car", label: "รถยนต์ / โรดทริป", legacyEmoji: "🚗" },
  { id: "bike", label: "จักรยาน", legacyEmoji: "🚲" },
  { id: "paw", label: "สัตว์เลี้ยง / คาเฟ่แมว", legacyEmoji: "🐾" },
  { id: "heart", label: "สถานที่โปรด", legacyEmoji: "💖" },
];

const VALID_ICON_IDS = new Set<string>(PLACE_CUSTOM_ICONS.map((i) => i.id));

const EMOJI_TO_ICON_ID = new Map<string, PlaceCustomIconId>();
for (const ic of PLACE_CUSTOM_ICONS) {
  EMOJI_TO_ICON_ID.set(ic.legacyEmoji.replace(/\uFE0F/g, ""), ic.id);
}

const STROKE = "#4A3B52";

export function resolvePlaceIconId(
  value?: string | null,
  category?: PlaceCategory | null
): PlaceCustomIconId | null {
  if (value && value.trim()) {
    const raw = value.trim();
    if (raw.startsWith("icon:")) {
      const id = raw.slice(5);
      if (VALID_ICON_IDS.has(id)) return id as PlaceCustomIconId;
    }
    if (VALID_ICON_IDS.has(raw)) return raw as PlaceCustomIconId;
    const normalized = raw.replace(/\uFE0F/g, "");
    const mapped = EMOJI_TO_ICON_ID.get(normalized);
    if (mapped) return mapped;
  }
  if (category && VALID_ICON_IDS.has(category)) {
    return category as PlaceCustomIconId;
  }
  return null;
}

function renderPlaceIconArtwork(id: PlaceCustomIconId): React.ReactNode {
  switch (id) {
    case "cafe":
      return (
        <>
          <path d="M9.5 18L11.2 27.5H20.8L22.5 18Z" fill="#FFD0B5" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M13.5 18.5L14.2 27M18.5 18.5L17.8 27" stroke="#E8A582" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M7.5 17.5C7.5 13.8 11.2 11 16 11C20.8 11 24.5 13.8 24.5 17.5C24.5 18.8 23.4 19.6 22 19.6C20.7 19.6 19.8 18.8 19 18.8C18.1 18.8 17.3 19.8 16 19.8C14.7 19.8 13.9 18.8 13 18.8C12.2 18.8 11.3 19.6 10 19.6C8.6 19.6 7.5 18.8 7.5 17.5Z" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M11 13C11 9.8 13.2 8 16 8C18.8 8 21 9.8 21 13" fill="#FFFDF9" stroke={STROKE} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="16" cy="6.8" r="2.6" fill="#FF5D8F" stroke={STROKE} strokeWidth="1.6" />
          <circle cx="15" cy="5.9" r="0.8" fill="#FFFFFF" />
          <circle cx="11.5" cy="15.5" r="1" fill="#FFFFFF" />
        </>
      );
    case "stay":
      return (
        <>
          <rect x="7" y="15" width="18" height="12" rx="2.5" fill="#FFF3B0" stroke={STROKE} strokeWidth="1.75" />
          <path d="M4.5 16.5L16 6.5L27.5 16.5Z" fill="#D8BFFF" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M13.5 27V21.5C13.5 20.1 14.6 19 16 19C17.4 19 18.5 20.1 18.5 21.5V27" fill="#FF8FAB" stroke={STROKE} strokeWidth="1.6" />
          <rect x="20.2" y="18.2" width="3.2" height="3.2" rx="0.8" fill="#A8DCFF" stroke={STROKE} strokeWidth="1.2" />
          <rect x="8.6" y="18.2" width="3.2" height="3.2" rx="0.8" fill="#A8DCFF" stroke={STROKE} strokeWidth="1.2" />
          <circle cx="16" cy="12.5" r="1.4" fill="#FFFFFF" stroke={STROKE} strokeWidth="1.2" />
        </>
      );
    case "nature":
      return (
        <>
          <path d="M16 27V14" stroke={STROKE} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M16 18C16 11.5 10.5 7 5.5 7.5C5 13 9.5 18.5 16 18Z" fill="#B5F2CC" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M16 16C16 9.5 21.5 5 26.5 5.5C27 11 22.5 16.5 16 16Z" fill="#6EE7B7" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M9.5 11.5L14 15.5M22.5 9.5L18 13.5" stroke="#2F855A" strokeWidth="1.3" strokeLinecap="round" />
          <circle cx="12" cy="10.2" r="0.9" fill="#FFFFFF" />
        </>
      );
    case "food":
      return (
        <>
          <path d="M11 6.5C10.5 8 11.5 8.8 11 10.2M16 5.5C15.5 7 16.5 7.8 16 9.2M21 6.5C20.5 8 21.5 8.8 21 10.2" stroke="#FF8FAB" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M5.5 15H26.5C26.5 21.6 22 25.8 16 25.8C10 25.8 5.5 21.6 5.5 15Z" fill="#FFD166" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M11 25.8L12 27.5H20L21 25.8" fill="#FFE3EC" stroke={STROKE} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M6.5 18.2H25.5" stroke="#FFFDF9" strokeWidth="1.5" strokeLinecap="round" />
          <ellipse cx="16" cy="14.5" rx="9" ry="2.6" fill="#FFF3B0" stroke={STROKE} strokeWidth="1.4" />
          <circle cx="12.5" cy="14.2" r="1.5" fill="#FF8FAB" />
          <ellipse cx="19.5" cy="14" rx="2.1" ry="1.4" fill="#FFFFFF" stroke={STROKE} strokeWidth="1" />
          <circle cx="19.5" cy="14" r="0.7" fill="#FBBF24" />
          <path d="M21 8.5L26.5 12" stroke={STROKE} strokeWidth="1.6" strokeLinecap="round" />
        </>
      );
    case "shopping":
      return (
        <>
          <path d="M11.5 12V9.5C11.5 7 13.5 5.2 16 5.2C18.5 5.2 20.5 7 20.5 9.5V12" fill="none" stroke={STROKE} strokeWidth="1.75" strokeLinecap="round" />
          <path d="M7.5 11.5H24.5L26 26.5C26 27 25.5 27.5 24.8 27.5H7.2C6.5 27.5 6 27 6 26.5L7.5 11.5Z" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M12.5 18.5C13.8 20.8 18.2 20.8 19.5 18.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="10.5" cy="15" r="1" fill="#FFFFFF" />
          <path d="M16 12.2L14 10.6L16 14L18 10.6Z" fill="#FFF3B0" stroke={STROKE} strokeWidth="1" strokeLinejoin="round" />
        </>
      );
    case "photo":
      return (
        <>
          <path d="M11 9.5L12.5 7H19.5L21 9.5" fill="#A8DCFF" stroke={STROKE} strokeWidth="1.7" strokeLinejoin="round" />
          <rect x="4.5" y="9.5" width="23" height="16.5" rx="4.5" fill="#D6EEFF" stroke={STROKE} strokeWidth="1.75" />
          <circle cx="16" cy="17.8" r="5.5" fill="#FFFFFF" stroke={STROKE} strokeWidth="1.7" />
          <circle cx="16" cy="17.8" r="3.4" fill="#7CC6FE" stroke={STROKE} strokeWidth="1.4" />
          <circle cx="14.7" cy="16.5" r="1.2" fill="#FFFFFF" />
          <circle cx="23" cy="13.2" r="1.5" fill="#FF8FAB" />
          <rect x="7.5" y="12.2" width="3" height="1.8" rx="0.9" fill="#FFF3B0" stroke={STROKE} strokeWidth="1" />
        </>
      );
    case "culture":
      return (
        <>
          <path d="M5 9C9 10.8 23 10.8 27 9L26 12.2C22 13.5 10 13.5 6 12.2Z" fill="#FF8FAB" stroke={STROKE} strokeWidth="1.7" strokeLinejoin="round" />
          <rect x="7" y="14.5" width="18" height="2.8" rx="1" fill="#FF8FAB" stroke={STROKE} strokeWidth="1.6" />
          <rect x="9.5" y="12.5" width="2.8" height="14.8" rx="1" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.6" />
          <rect x="19.7" y="12.5" width="2.8" height="14.8" rx="1" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.6" />
          <rect x="14.5" y="12.2" width="3" height="4.8" rx="0.7" fill="#FFF3B0" stroke={STROKE} strokeWidth="1.3" />
          <circle cx="9.2" cy="10.8" r="0.8" fill="#FFFFFF" />
        </>
      );
    case "transport":
      return (
        <>
          <rect x="8.5" y="5" width="15" height="19.5" rx="6.5" fill="#FFFFFF" stroke={STROKE} strokeWidth="1.75" />
          <rect x="8.5" y="16.5" width="15" height="3.2" fill="#7CC6FE" />
          <rect x="11" y="9" width="10" height="5.5" rx="2" fill="#A8DCFF" stroke={STROKE} strokeWidth="1.5" />
          <circle cx="12.3" cy="21.5" r="1.4" fill="#FFD166" stroke={STROKE} strokeWidth="1" />
          <circle cx="19.7" cy="21.5" r="1.4" fill="#FFD166" stroke={STROKE} strokeWidth="1" />
          <path d="M10 27L12 24.5M22 27L20 24.5M8.5 27H23.5" stroke={STROKE} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="13" cy="10.8" r="0.8" fill="#FFFFFF" />
        </>
      );
    case "activity":
      return (
        <>
          <path d="M16 14L10 27M16 14L22 27M8.5 27H23.5" stroke={STROKE} strokeWidth="1.75" strokeLinecap="round" />
          <circle cx="16" cy="14" r="8.2" fill="none" stroke="#B185DB" strokeWidth="2.1" />
          <circle cx="16" cy="14" r="8.2" fill="none" stroke={STROKE} strokeWidth="1.4" />
          <path d="M16 5.8V22.2M7.8 14H24.2M10.2 8.2L21.8 19.8M21.8 8.2L10.2 19.8" stroke="#D8BFFF" strokeWidth="1.2" />
          <circle cx="16" cy="5.8" r="2.2" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.2" />
          <circle cx="24.2" cy="14" r="2.2" fill="#A8DCFF" stroke={STROKE} strokeWidth="1.2" />
          <circle cx="7.8" cy="14" r="2.2" fill="#FFF3B0" stroke={STROKE} strokeWidth="1.2" />
          <circle cx="16" cy="22.2" r="2.2" fill="#B5F2CC" stroke={STROKE} strokeWidth="1.2" />
          <circle cx="16" cy="14" r="2.2" fill="#FFD166" stroke={STROKE} strokeWidth="1.3" />
        </>
      );
    case "coffee":
      return (
        <>
          <path d="M12.5 5.5C12 7 13 7.8 12.5 9M17.5 5.5C17 7 18 7.8 17.5 9" stroke="#D8BFFF" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M22.5 14H24.2C26 14 27 15.2 27 16.8C27 18.4 26 19.6 24.2 19.6H22" fill="none" stroke={STROKE} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M7 11.5H23V18C23 22.5 19.8 25.5 15 25.5C10.2 25.5 7 22.5 7 18V11.5Z" fill="#FFE3EC" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M6 25.8H24" stroke={STROKE} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M15 21C15 21 12 19 12 17.2C12 16.2 12.8 15.5 13.7 15.5C14.3 15.5 14.8 15.9 15 16.4C15.2 15.9 15.7 15.5 16.3 15.5C17.2 15.5 18 16.2 18 17.2C18 19 15 21 15 21Z" fill="#FF8FAB" />
          <circle cx="9.8" cy="14.5" r="0.9" fill="#FFFFFF" />
        </>
      );
    case "boba":
      return (
        <>
          <path d="M17.5 5L19.5 11.5" stroke="#FF8FAB" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M9.5 11.5H22.5L20.8 26.5C20.7 27.1 20.1 27.5 19.5 27.5H12.5C11.9 27.5 11.3 27.1 11.2 26.5L9.5 11.5Z" fill="#FFD0B5" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M8.5 11.5C8.5 9.8 11.8 8.8 16 8.8C20.2 8.8 23.5 9.8 23.5 11.5Z" fill="#FFFFFF" stroke={STROKE} strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="13.2" cy="24.2" r="1.4" fill={STROKE} />
          <circle cx="16.2" cy="24.8" r="1.4" fill={STROKE} />
          <circle cx="19" cy="23.8" r="1.4" fill={STROKE} />
          <circle cx="14.5" cy="21.6" r="1.2" fill={STROKE} />
          <circle cx="12.2" cy="15" r="0.9" fill="#FFFFFF" />
        </>
      );
    case "cake":
      return (
        <>
          <path d="M6 17.5L22 9.5L26.5 15V25.5H6Z" fill="#FFFDF9" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M6 17.5H26.5V20.5H6Z" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.4" />
          <path d="M6 20.5H26.5V25.5H6Z" fill="#FFF3B0" stroke={STROKE} strokeWidth="1.6" />
          <circle cx="16" cy="9.2" r="2.8" fill="#FF5D8F" stroke={STROKE} strokeWidth="1.6" />
          <path d="M16 6.4L17.5 4.8" stroke="#2F855A" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="15" cy="8.2" r="0.8" fill="#FFFFFF" />
        </>
      );
    case "croissant":
      return (
        <>
          <path d="M6 18.5C5.5 13 10.5 9.5 16 9.5C21.5 9.5 26.5 13 26 18.5C25.5 21.5 22.8 22.8 20.5 21.2C18.8 20 17.6 18.2 16 18.2C14.4 18.2 13.2 20 11.5 21.2C9.2 22.8 6.5 21.5 6 18.5Z" fill="#FFD166" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M12.5 10.5C13.5 13.5 13.5 16.5 12 19.5M19.5 10.5C18.5 13.5 18.5 16.5 20 19.5" stroke="#D97706" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="15.5" cy="12.8" r="1" fill="#FFFFFF" />
        </>
      );
    case "pizza":
      return (
        <>
          <path d="M6.5 9.5C12.5 6 19.5 6 25.5 9.5L16 26.5Z" fill="#FFF3B0" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M6.5 9.5C12.5 6 19.5 6 25.5 9.5L23.8 12.6C18.8 9.9 13.2 9.9 8.2 12.6Z" fill="#FDBA74" stroke={STROKE} strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="13.5" cy="15.5" r="2" fill="#FF8FAB" stroke={STROKE} strokeWidth="1.1" />
          <circle cx="18.8" cy="16.2" r="1.8" fill="#FF8FAB" stroke={STROKE} strokeWidth="1.1" />
          <circle cx="16" cy="21" r="1.6" fill="#FF8FAB" stroke={STROKE} strokeWidth="1.1" />
          <circle cx="12.8" cy="14.8" r="0.6" fill="#FFFFFF" />
        </>
      );
    case "cocktail":
      return (
        <>
          <path d="M18.5 8.5L22.5 4.8" stroke={STROKE} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M19.5 6.8C21.5 5 24.5 5.2 25.5 7.5L19.5 6.8Z" fill="#FF8FAB" stroke={STROKE} strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M7.5 10.5H24.5L16 20Z" fill="#A8DCFF" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M16 20V26.5M12 26.5H20" stroke={STROKE} strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="11.8" cy="12.5" r="1.3" fill="#FFF3B0" />
          <circle cx="16" cy="14.2" r="1" fill="#FFFFFF" />
        </>
      );
    case "icecream":
      return (
        <>
          <path d="M11.2 16.5L16 27.5L20.8 16.5Z" fill="#FFD0B5" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M13 20.5H19M14.2 23.5H17.8" stroke="#D97706" strokeWidth="1.1" strokeLinecap="round" />
          <path d="M10.5 16.2C9.5 13 11.8 10.5 14 10.5C14.4 7.8 17.8 7.5 18.8 10C21.2 10 22.8 12.8 21.5 16.2Z" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <circle cx="16" cy="7.2" r="2" fill="#FFF3B0" stroke={STROKE} strokeWidth="1.3" />
          <circle cx="13.2" cy="13.2" r="0.9" fill="#FFFFFF" />
        </>
      );
    case "camp":
      return (
        <>
          <path d="M5 24.5H27" stroke={STROKE} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M6.5 24.5L15.5 9L24.5 24.5Z" fill="#B5F2CC" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M13 24.5L15.5 17L18 24.5Z" fill="#4A3B52" />
          <path d="M15.5 9L13.5 6.2M15.5 9L17.5 6.2" stroke={STROKE} strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="24" cy="9.5" r="2.6" fill="#FFF3B0" stroke={STROKE} strokeWidth="1.3" />
        </>
      );
    case "mountain":
      return (
        <>
          <path d="M4.5 25L12.5 10.5L17.5 18.5L21 13L27.5 25Z" fill="#A8DCFF" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M12.5 10.5L9.7 15.6L12.5 14.5L15.3 15.8Z" fill="#FFFFFF" stroke={STROKE} strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M21 13L18.8 16.5L21 15.8L23.2 16.8Z" fill="#FFFFFF" stroke={STROKE} strokeWidth="1.2" strokeLinejoin="round" />
          <circle cx="23.5" cy="7.5" r="2.4" fill="#FFD166" stroke={STROKE} strokeWidth="1.2" />
        </>
      );
    case "beach":
      return (
        <>
          <path d="M5 25.5C9.5 22.8 22.5 22.8 27 25.5" fill="#FFF3B0" stroke={STROKE} strokeWidth="1.75" strokeLinecap="round" />
          <path d="M16 24.2L14 13.5" stroke={STROKE} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M6.5 15.5C7 9.8 11.2 6.8 14.5 7.5C18.5 6.2 23 8.8 24.5 13.5Z" fill="#FF8FAB" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M14.5 7.5L15 14.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="24" cy="7" r="2.1" fill="#FFD166" />
        </>
      );
    case "wave":
      return (
        <>
          <path d="M4.5 18C7 12.5 13 10.5 16 14C17.5 15.8 16 18 14.2 17.2C12.8 16.6 13.2 14.5 14.8 14.8" fill="none" stroke={STROKE} strokeWidth="1.9" strokeLinecap="round" />
          <path d="M4.5 22C7.5 19.5 10.5 19.5 13.5 22C16.5 24.5 19.5 24.5 22.5 22C24.5 20.4 26 20.4 27.5 21.5" fill="none" stroke="#7CC6FE" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M4.5 22C7.5 19.5 10.5 19.5 13.5 22C16.5 24.5 19.5 24.5 22.5 22C24.5 20.4 26 20.4 27.5 21.5" fill="none" stroke={STROKE} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="21.5" cy="11" r="1.4" fill="#A8DCFF" />
          <circle cx="24.5" cy="14" r="1" fill="#D6EEFF" />
        </>
      );
    case "sakura":
      return (
        <>
          <circle cx="16" cy="9.5" r="4.2" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.5" />
          <circle cx="22.2" cy="14" r="4.2" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.5" />
          <circle cx="19.8" cy="21.2" r="4.2" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.5" />
          <circle cx="12.2" cy="21.2" r="4.2" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.5" />
          <circle cx="9.8" cy="14" r="4.2" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.5" />
          <circle cx="16" cy="16" r="3" fill="#FFF3B0" stroke={STROKE} strokeWidth="1.4" />
          <circle cx="15" cy="15" r="0.8" fill="#FFFFFF" />
        </>
      );
    case "onsen":
      return (
        <>
          <path d="M11 13C10 10.5 12 9 11 6.5M16 12C15 9.5 17 8 16 5.5M21 13C20 10.5 22 9 21 6.5" stroke="#FF8FAB" strokeWidth="1.7" strokeLinecap="round" />
          <ellipse cx="16" cy="21.5" rx="10.5" ry="5" fill="#A8DCFF" stroke={STROKE} strokeWidth="1.75" />
          <ellipse cx="16" cy="21" rx="6.5" ry="2.6" fill="#D6EEFF" />
          <circle cx="11" cy="21" r="0.9" fill="#FFFFFF" />
        </>
      );
    case "hotel":
      return (
        <>
          <rect x="7" y="8" width="18" height="19" rx="2.5" fill="#EDE2FF" stroke={STROKE} strokeWidth="1.75" />
          <rect x="11" y="5.5" width="10" height="3.2" rx="1.2" fill="#FFD166" stroke={STROKE} strokeWidth="1.4" />
          <rect x="10.5" y="12" width="3" height="3" rx="0.6" fill="#FFFFFF" stroke={STROKE} strokeWidth="1.1" />
          <rect x="18.5" y="12" width="3" height="3" rx="0.6" fill="#FFFFFF" stroke={STROKE} strokeWidth="1.1" />
          <rect x="10.5" y="17.5" width="3" height="3" rx="0.6" fill="#FFFFFF" stroke={STROKE} strokeWidth="1.1" />
          <rect x="18.5" y="17.5" width="3" height="3" rx="0.6" fill="#FFFFFF" stroke={STROKE} strokeWidth="1.1" />
          <path d="M13.5 27V23C13.5 21.8 14.6 21 16 21C17.4 21 18.5 21.8 18.5 23V27" fill="#FF8FAB" stroke={STROKE} strokeWidth="1.4" />
        </>
      );
    case "plane":
      return (
        <>
          <path d="M6 17.5L13 15L19.5 7.5L22.5 8.5L19 15.5L25.5 14L26.5 16L21.5 19.5L19 25.5L16.2 24.5L16.2 19L10.5 20.5L8.2 23.2L6.2 22.5L7.5 18.5Z" fill="#A8DCFF" stroke={STROKE} strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="15" cy="16" r="1" fill="#FFFFFF" />
        </>
      );
    case "car":
      return (
        <>
          <path d="M7.5 17L9.8 11.2C10.3 10 11.5 9.2 12.8 9.2H19.2C20.5 9.2 21.7 10 22.2 11.2L24.5 17Z" fill="#D6EEFF" stroke={STROKE} strokeWidth="1.7" strokeLinejoin="round" />
          <rect x="5" y="16.5" width="22" height="7" rx="3" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.75" />
          <circle cx="10.2" cy="23.8" r="2.8" fill="#4A3B52" />
          <circle cx="10.2" cy="23.8" r="1.2" fill="#FFFFFF" />
          <circle cx="21.8" cy="23.8" r="2.8" fill="#4A3B52" />
          <circle cx="21.8" cy="23.8" r="1.2" fill="#FFFFFF" />
          <circle cx="8.2" cy="19.5" r="1.1" fill="#FFF3B0" />
          <circle cx="23.8" cy="19.5" r="1.1" fill="#FFF3B0" />
        </>
      );
    case "bike":
      return (
        <>
          <circle cx="9.2" cy="21" r="4.5" fill="none" stroke={STROKE} strokeWidth="1.8" />
          <circle cx="22.8" cy="21" r="4.5" fill="none" stroke={STROKE} strokeWidth="1.8" />
          <path d="M9.2 21L13.5 13.5H19.5L22.8 21M13.5 13.5L16.5 21H9.2" fill="none" stroke="#FF8FAB" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M18.5 11.2H21.2M12 12H14.5" stroke={STROKE} strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case "paw":
      return (
        <>
          <ellipse cx="16" cy="20.5" rx="5.8" ry="4.6" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.7" />
          <ellipse cx="9" cy="14" rx="2.3" ry="2.8" transform="rotate(-18 9 14)" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.5" />
          <ellipse cx="13.5" cy="9.8" rx="2.2" ry="2.8" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.5" />
          <ellipse cx="18.5" cy="9.8" rx="2.2" ry="2.8" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.5" />
          <ellipse cx="23" cy="14" rx="2.3" ry="2.8" transform="rotate(18 23 14)" fill="#FFB5CC" stroke={STROKE} strokeWidth="1.5" />
          <circle cx="14.2" cy="19.2" r="1" fill="#FFFFFF" />
        </>
      );
    case "heart":
      return (
        <>
          <path d="M16 26.2C16 26.2 6 19.6 6 12.6C6 9 8.8 6.5 12 6.5C13.9 6.5 15.4 7.5 16 9C16.6 7.5 18.1 6.5 20 6.5C23.2 6.5 26 9 26 12.6C26 19.6 16 26.2 16 26.2Z" fill="#FF8FAB" stroke={STROKE} strokeWidth="1.75" strokeLinejoin="round" />
          <circle cx="11.2" cy="11.2" r="1.4" fill="#FFFFFF" />
          <path d="M24.2 5.2L24.8 7L26.5 7.5L24.8 8.1L24.2 9.8L23.6 8.1L21.9 7.5L23.6 7Z" fill="#FFF3B0" stroke={STROKE} strokeWidth="0.9" strokeLinejoin="round" />
        </>
      );
  }
}

export function PlaceIcon({
  value,
  category,
  className = "w-6 h-6",
}: {
  value?: string | null;
  category?: PlaceCategory | null;
  className?: string;
}) {
  const iconId = resolvePlaceIconId(value, category);
  if (!iconId) {
    return <span className={className}>{value || "📍"}</span>;
  }
  return (
    <svg
      viewBox="0 0 32 32"
      className={`${className} shrink-0`}
      fill="none"
      aria-hidden="true"
    >
      {renderPlaceIconArtwork(iconId)}
    </svg>
  );
}

export function PlaceIconSvg({
  value,
  category,
  cx,
  cy,
  size,
}: {
  value?: string | null;
  category?: PlaceCategory | null;
  cx: number;
  cy: number;
  size: number;
}) {
  const iconId = resolvePlaceIconId(value, category);
  if (!iconId) {
    return (
      <text
        x={cx}
        y={cy}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={size * 0.78}
      >
        {value || "📍"}
      </text>
    );
  }
  return (
    <svg
      x={cx - size / 2}
      y={cy - size / 2}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      {renderPlaceIconArtwork(iconId)}
    </svg>
  );
}
