import type { PlaceCategory } from "@/types/trip";

export interface CategoryMeta {
  id: PlaceCategory;
  labelTh: string;
  labelEn: string;
  emoji: string;
  bgHex: string;
  borderHex: string;
  textHex: string;
  pinBg: string;
}

export const PLACE_CATEGORIES: Record<PlaceCategory, CategoryMeta> = {
  cafe: {
    id: "cafe",
    labelTh: "คาเฟ่",
    labelEn: "Cafe",
    emoji: "🧁",
    bgHex: "#FFE3EC",
    borderHex: "#FF8FAB",
    textHex: "#9D2B54",
    pinBg: "#FF8FAB",
  },
  stay: {
    id: "stay",
    labelTh: "ที่พัก",
    labelEn: "Stay",
    emoji: "🏡",
    bgHex: "#EDE2FF",
    borderHex: "#B185DB",
    textHex: "#5B328A",
    pinBg: "#B185DB",
  },
  nature: {
    id: "nature",
    labelTh: "น้ำตก / ธรรมชาติ",
    labelEn: "Waterfall / Nature",
    emoji: "🌿",
    bgHex: "#DCFCE7",
    borderHex: "#6EE7B7",
    textHex: "#166534",
    pinBg: "#4ADE80",
  },
  food: {
    id: "food",
    labelTh: "ร้านอาหาร",
    labelEn: "Food",
    emoji: "🍜",
    bgHex: "#FFF3B0",
    borderHex: "#FBBF24",
    textHex: "#92400E",
    pinBg: "#FBBF24",
  },
  shopping: {
    id: "shopping",
    labelTh: "ช้อปปิ้ง",
    labelEn: "Shopping",
    emoji: "🛍️",
    bgHex: "#FCE7F3",
    borderHex: "#F472B6",
    textHex: "#9D174D",
    pinBg: "#F472B6",
  },
  photo: {
    id: "photo",
    labelTh: "จุดถ่ายรูป",
    labelEn: "Photo Spot",
    emoji: "📸",
    bgHex: "#D6EEFF",
    borderHex: "#7CC6FE",
    textHex: "#075985",
    pinBg: "#60A5FA",
  },
  culture: {
    id: "culture",
    labelTh: "วัด / วัฒนธรรม",
    labelEn: "Temple / Culture",
    emoji: "⛩️",
    bgHex: "#FFE8D6",
    borderHex: "#FDBA74",
    textHex: "#9A3412",
    pinBg: "#FB923C",
  },
  transport: {
    id: "transport",
    labelTh: "การเดินทาง",
    labelEn: "Transport",
    emoji: "🚄",
    bgHex: "#E0F2FE",
    borderHex: "#38BDF8",
    textHex: "#0C4A6E",
    pinBg: "#38BDF8",
  },
  activity: {
    id: "activity",
    labelTh: "กิจกรรม / สวนสนุก",
    labelEn: "Activity",
    emoji: "🎡",
    bgHex: "#F3E8FF",
    borderHex: "#C084FC",
    textHex: "#6B21A8",
    pinBg: "#C084FC",
  },
};

export const CATEGORY_LIST: CategoryMeta[] = Object.values(PLACE_CATEGORIES);

// Soft pastel fills assigned distinctly to active provinces/districts/countries on the map
export const MAP_PASTEL_PALETTE = [
  "#FFB5CC", // cotton candy pink
  "#A8DCFF", // sky pastel blue
  "#FFE699", // butter yellow
  "#D8BFFF", // lavender purple
  "#B5F2CC", // mint cream
  "#FFD0B5", // peach cream
  "#FF9EBB", // strawberry rose
  "#9EE6E8", // aqua frost
  "#FBE39C", // honey lemon
  "#C7C9FF", // periwinkle mist
  "#C6F6B6", // pistachio pastel
  "#FFC6DA", // sakura blossom
  "#B3E5FC", // baby cerulean
  "#F5C6FF", // soft orchid
  "#FFDCB8", // apricot milk
  "#A9EAD2", // seafoam green
  "#FFE0EB", // rose quartz
  "#D0E7FF", // cloud azure
];

// Distinct muted smoke-slate/plum-teal fills for unvisited map cells so each region has a unique color
export const UNVISITED_MAP_PALETTE = [
  "#4A4E69",
  "#575D7B",
  "#3F455E",
  "#5F5473",
  "#475970",
  "#544A68",
  "#3D4E63",
  "#635F7E",
  "#4E5570",
  "#5A4F6B",
  "#425064",
  "#57637C",
  "#504964",
  "#3B4458",
  "#615B76",
  "#48536B",
];

export const UNVISITED_MAP_FILL = "#4A4E69";
export const UNVISITED_MAP_STROKE = "#2D3047";

function hashRegionCode(code: string, idx: number): number {
  let h = idx * 131 + 17;
  for (let i = 0; i < code.length; i++) {
    h = (h * 33 + code.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function getDistinctRegionColor(
  code: string,
  idx: number,
  isVisited: boolean
): string {
  const hash = hashRegionCode(code || String(idx), idx);
  if (isVisited) {
    return MAP_PASTEL_PALETTE[hash % MAP_PASTEL_PALETTE.length];
  }
  return UNVISITED_MAP_PALETTE[hash % UNVISITED_MAP_PALETTE.length];
}

export const CUTE_GIF_PRESETS = [
  {
    id: "sakura-train",
    label: "รถไฟซากุระ",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExaXh2aWZqNHJ2eDlxamh0eDR3eGx4aTR6aXZiNHN0c3p6dnUzbjZpaiZlcD12MV9naWZzX3NlYXJjaCZjdD1n/3o7TKMt1VVNkHV2PaE/giphy.gif",
    fallbackEmoji: "🌸🚄",
  },
  {
    id: "cute-cloud",
    label: "ก้อนเมฆพาสเทล",
    url: "",
    fallbackEmoji: "☁️✨",
  },
  {
    id: "happy-plane",
    label: "เครื่องบินออกเดินทาง",
    url: "",
    fallbackEmoji: "✈️🌈",
  },
  {
    id: "cafe-bear",
    label: "น้องหมีคาเฟ่",
    url: "",
    fallbackEmoji: "🧸🧁",
  },
];

export const SUPPORTED_COUNTRIES = [
  { code: "TH", nameTh: "ประเทศไทย", nameEn: "Thailand", flag: "🇹🇭" },
  { code: "JP", nameTh: "ญี่ปุ่น", nameEn: "Japan", flag: "🇯🇵" },
  { code: "KR", nameTh: "เกาหลีใต้", nameEn: "South Korea", flag: "🇰🇷" },
  { code: "TW", nameTh: "ไต้หวัน", nameEn: "Taiwan", flag: "🇹🇼" },
  { code: "VN", nameTh: "เวียดนาม", nameEn: "Vietnam", flag: "🇻🇳" },
  { code: "OTHER", nameTh: "ประเทศอื่นๆ (แผนที่โลก)", nameEn: "Other Countries", flag: "🌍" },
];
