import React from "react";

export interface ThaiBankInfo {
  code: string;
  shortName: string;
  thaiName: string;
  primaryColor: string;
  accentColor: string;
  bgColor: string;
  textColor: string;
  motif:
    | "leaf"
    | "lotus_purple"
    | "lotus_blue"
    | "bird"
    | "crown"
    | "twin"
    | "piggy"
    | "rice"
    | "house"
    | "stripes"
    | "diamond"
    | "star"
    | "wave"
    | "crest"
    | "coin"
    | "crescent"
    | "lucky"
    | "ribbon"
    | "wallet";
}

export const THAI_BANKS: ThaiBankInfo[] = [
  {
    code: "KBANK",
    shortName: "KBank",
    thaiName: "กสิกรไทย",
    primaryColor: "#16A34A",
    accentColor: "#86EFAC",
    bgColor: "#DCFCE7",
    textColor: "#14532D",
    motif: "leaf",
  },
  {
    code: "SCB",
    shortName: "SCB",
    thaiName: "ไทยพาณิชย์",
    primaryColor: "#6D28D9",
    accentColor: "#FACC15",
    bgColor: "#F3E8FF",
    textColor: "#4C1D95",
    motif: "lotus_purple",
  },
  {
    code: "BBL",
    shortName: "BBL",
    thaiName: "กรุงเทพ",
    primaryColor: "#1D4ED8",
    accentColor: "#93C5FD",
    bgColor: "#DBEAFE",
    textColor: "#1E3A8A",
    motif: "lotus_blue",
  },
  {
    code: "KTB",
    shortName: "Krungthai",
    thaiName: "กรุงไทย",
    primaryColor: "#0EA5E9",
    accentColor: "#BAE6FD",
    bgColor: "#E0F2FE",
    textColor: "#075985",
    motif: "bird",
  },
  {
    code: "BAY",
    shortName: "Krungsri",
    thaiName: "กรุงศรีอยุธยา",
    primaryColor: "#EAB308",
    accentColor: "#FEF08A",
    bgColor: "#FEF9C3",
    textColor: "#854D0E",
    motif: "crown",
  },
  {
    code: "TTB",
    shortName: "ttb",
    thaiName: "ทหารไทยธนชาต",
    primaryColor: "#2563EB",
    accentColor: "#FB923C",
    bgColor: "#EFF6FF",
    textColor: "#1E40AF",
    motif: "twin",
  },
  {
    code: "GSB",
    shortName: "GSB",
    thaiName: "ออมสิน",
    primaryColor: "#EC4899",
    accentColor: "#FBCFE8",
    bgColor: "#FCE7F3",
    textColor: "#9D174D",
    motif: "piggy",
  },
  {
    code: "BAAC",
    shortName: "BAAC",
    thaiName: "ธ.ก.ส.",
    primaryColor: "#15803D",
    accentColor: "#FDE047",
    bgColor: "#ECFDF5",
    textColor: "#14532D",
    motif: "rice",
  },
  {
    code: "GHB",
    shortName: "GHB",
    thaiName: "อาคารสงเคราะห์",
    primaryColor: "#F97316",
    accentColor: "#FED7AA",
    bgColor: "#FFF7ED",
    textColor: "#9A3412",
    motif: "house",
  },
  {
    code: "UOB",
    shortName: "UOB",
    thaiName: "ยูโอบี",
    primaryColor: "#1D4ED8",
    accentColor: "#EF4444",
    bgColor: "#EFF6FF",
    textColor: "#1E3A8A",
    motif: "stripes",
  },
  {
    code: "CIMB",
    shortName: "CIMB",
    thaiName: "ซีไอเอ็มบี ไทย",
    primaryColor: "#DC2626",
    accentColor: "#FCA5A5",
    bgColor: "#FEF2F2",
    textColor: "#991B1B",
    motif: "diamond",
  },
  {
    code: "KKP",
    shortName: "KKP",
    thaiName: "เกียรตินาคินภัทร",
    primaryColor: "#5B21B6",
    accentColor: "#C4B5FD",
    bgColor: "#EDE9FE",
    textColor: "#4C1D95",
    motif: "star",
  },
  {
    code: "TISCO",
    shortName: "TISCO",
    thaiName: "ทิสโก้",
    primaryColor: "#2563EB",
    accentColor: "#60A5FA",
    bgColor: "#DBEAFE",
    textColor: "#1E3A8A",
    motif: "wave",
  },
  {
    code: "LHBANK",
    shortName: "LH Bank",
    thaiName: "แลนด์ แอนด์ เฮ้าส์",
    primaryColor: "#0284C7",
    accentColor: "#FACC15",
    bgColor: "#F0F9FF",
    textColor: "#075985",
    motif: "crest",
  },
  {
    code: "TCRB",
    shortName: "Thai Credit",
    thaiName: "ไทยเครดิต",
    primaryColor: "#0369A1",
    accentColor: "#FBBF24",
    bgColor: "#E0F2FE",
    textColor: "#0C4A6E",
    motif: "coin",
  },
  {
    code: "IBANK",
    shortName: "ibank",
    thaiName: "อิสลามฯ (ibank)",
    primaryColor: "#059669",
    accentColor: "#FDE047",
    bgColor: "#D1FAE5",
    textColor: "#065F46",
    motif: "crescent",
  },
  {
    code: "ICBC",
    shortName: "ICBC",
    thaiName: "ไอซีบีซี (ไทย)",
    primaryColor: "#E11D48",
    accentColor: "#FFE4E6",
    bgColor: "#FFF1F2",
    textColor: "#9F1239",
    motif: "lucky",
  },
  {
    code: "SCBT",
    shortName: "Standard Chartered",
    thaiName: "สแตนดาร์ดชาร์เตอร์ด",
    primaryColor: "#0D9488",
    accentColor: "#38BDF8",
    bgColor: "#CCFBF1",
    textColor: "#115E59",
    motif: "ribbon",
  },
  {
    code: "TRUEMONEY",
    shortName: "TrueMoney",
    thaiName: "ทรูมันนี่ วอลเล็ท",
    primaryColor: "#EA580C",
    accentColor: "#FACC15",
    bgColor: "#FFEDD5",
    textColor: "#9A3412",
    motif: "wallet",
  },
];

export function getThaiBank(code?: string): ThaiBankInfo | undefined {
  if (!code) return undefined;
  return THAI_BANKS.find((b) => b.code === code);
}

export function ThaiBankCartoonLogo({
  bankCode,
  className = "w-7 h-7",
}: {
  bankCode?: string;
  className?: string;
}) {
  const bank = getThaiBank(bankCode) || THAI_BANKS[0];

  return (
    <svg
      viewBox="0 0 48 48"
      className={`${className} shrink-0`}
      fill="none"
      aria-label={bank.thaiName}
    >
      <rect
        x="2"
        y="2"
        width="44"
        height="44"
        rx="14"
        fill={bank.bgColor}
        stroke="#4A3B52"
        strokeWidth="3"
      />
      <circle cx="24" cy="24" r="16" fill={bank.primaryColor} />

      {bank.motif === "leaf" && (
        <>
          <path
            d="M15 28 C15 18 24 13 33 15 C32 25 25 31 15 28 Z"
            fill={bank.accentColor}
            stroke="#FFFFFF"
            strokeWidth="2"
          />
          <path d="M16 28 Q23 23 29 18" stroke="#14532D" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {bank.motif === "lotus_purple" && (
        <>
          <path d="M24 12 L29 22 L24 31 L19 22 Z" fill={bank.accentColor} />
          <path d="M24 22 C17 18 14 23 17 29 L24 31 Z" fill="#E9D5FF" />
          <path d="M24 22 C31 18 34 23 31 29 L24 31 Z" fill="#E9D5FF" />
        </>
      )}
      {bank.motif === "lotus_blue" && (
        <>
          <path d="M24 12 C28 18 28 26 24 32 C20 26 20 18 24 12 Z" fill="#FFFFFF" />
          <path d="M15 22 C19 21 22 25 23 32 C17 30 15 26 15 22 Z" fill={bank.accentColor} />
          <path d="M33 22 C29 21 26 25 25 32 C31 30 33 26 33 22 Z" fill={bank.accentColor} />
        </>
      )}
      {bank.motif === "bird" && (
        <>
          <path
            d="M15 27 C17 17 26 13 34 16 C29 20 28 24 31 29 C24 30 19 29 15 27 Z"
            fill="#FFFFFF"
          />
          <circle cx="28" cy="19" r="1.8" fill={bank.primaryColor} />
          <path d="M32 18 L36 17 L33 21 Z" fill="#FACC15" />
        </>
      )}
      {bank.motif === "crown" && (
        <>
          <path
            d="M14 29 L16 18 L21 23 L24 15 L27 23 L32 18 L34 29 Z"
            fill="#FFFFFF"
            stroke="#854D0E"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="14" r="2" fill="#FFFFFF" />
        </>
      )}
      {bank.motif === "twin" && (
        <>
          <rect x="13" y="18" width="9" height="12" rx="4.5" fill="#FFFFFF" />
          <rect x="25" y="18" width="10" height="12" rx="5" fill={bank.accentColor} />
        </>
      )}
      {bank.motif === "piggy" && (
        <>
          <ellipse cx="24" cy="25" rx="10" ry="8" fill="#FFFFFF" />
          <circle cx="17" cy="18" r="3" fill="#FFFFFF" />
          <circle cx="31" cy="18" r="3" fill="#FFFFFF" />
          <ellipse cx="24" cy="26" rx="4" ry="2.6" fill={bank.accentColor} />
          <circle cx="20.5" cy="22" r="1.4" fill="#4A3B52" />
          <circle cx="27.5" cy="22" r="1.4" fill="#4A3B52" />
        </>
      )}
      {bank.motif === "rice" && (
        <>
          <path d="M24 33 L24 15" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
          <ellipse cx="20" cy="20" rx="3.5" ry="2" transform="rotate(-30 20 20)" fill={bank.accentColor} />
          <ellipse cx="28" cy="20" rx="3.5" ry="2" transform="rotate(30 28 20)" fill={bank.accentColor} />
          <ellipse cx="20" cy="26" rx="3.5" ry="2" transform="rotate(-30 20 26)" fill={bank.accentColor} />
          <ellipse cx="28" cy="26" rx="3.5" ry="2" transform="rotate(30 28 26)" fill={bank.accentColor} />
        </>
      )}
      {bank.motif === "house" && (
        <>
          <path d="M13 24 L24 14 L35 24 Z" fill="#FFFFFF" />
          <rect x="17" y="24" width="14" height="9" rx="2" fill={bank.accentColor} />
          <rect x="22" y="27" width="4" height="6" rx="1" fill="#FFFFFF" />
        </>
      )}
      {bank.motif === "stripes" && (
        <>
          <rect x="15" y="15" width="3.5" height="18" rx="1.7" fill="#FFFFFF" />
          <rect x="20.5" y="15" width="3.5" height="18" rx="1.7" fill="#FFFFFF" />
          <rect x="26" y="15" width="3.5" height="18" rx="1.7" fill="#FFFFFF" />
          <rect x="31" y="17" width="3.5" height="14" rx="1.7" fill={bank.accentColor} />
        </>
      )}
      {bank.motif === "diamond" && (
        <path d="M24 13 L35 24 L24 35 L13 24 Z" fill="#FFFFFF" stroke={bank.accentColor} strokeWidth="2" />
      )}
      {bank.motif === "star" && (
        <path
          d="M24 12 L27.2 20 L35.5 20.5 L29 25.8 L31 34 L24 29.4 L17 34 L19 25.8 L12.5 20.5 L20.8 20 Z"
          fill="#FFFFFF"
        />
      )}
      {bank.motif === "wave" && (
        <>
          <path d="M13 21 Q18.5 15 24 21 T35 21" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
          <path d="M13 28 Q18.5 22 24 28 T35 28" stroke={bank.accentColor} strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {bank.motif === "crest" && (
        <>
          <path d="M15 21 L24 14 L33 21 L30 32 H18 Z" fill="#FFFFFF" />
          <circle cx="24" cy="24" r="3.5" fill={bank.accentColor} />
        </>
      )}
      {bank.motif === "coin" && (
        <>
          <circle cx="24" cy="24" r="9.5" fill={bank.accentColor} stroke="#FFFFFF" strokeWidth="2" />
          <text x="24" y="28" textAnchor="middle" fontSize="11" fontWeight="900" fill="#0C4A6E">
            ฿
          </text>
        </>
      )}
      {bank.motif === "crescent" && (
        <>
          <path
            d="M27 14 A10 10 0 1 0 33 30 A7.8 7.8 0 1 1 27 14 Z"
            fill={bank.accentColor}
          />
          <circle cx="29" cy="20" r="2.5" fill="#FFFFFF" />
        </>
      )}
      {bank.motif === "lucky" && (
        <>
          <circle cx="24" cy="24" r="9.5" fill="#FFFFFF" />
          <rect x="20.5" y="20.5" width="7" height="7" rx="1.5" fill={bank.primaryColor} />
        </>
      )}
      {bank.motif === "ribbon" && (
        <>
          <path d="M17 17 C25 14 31 20 24 24 C17 28 23 34 31 31" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
          <circle cx="31" cy="18" r="2.8" fill={bank.accentColor} />
        </>
      )}
      {bank.motif === "wallet" && (
        <>
          <rect x="14" y="17" width="20" height="14" rx="4" fill="#FFFFFF" />
          <rect x="25" y="21.5" width="9" height="5" rx="2.5" fill={bank.accentColor} />
          <circle cx="28" cy="24" r="1.3" fill={bank.textColor} />
        </>
      )}
    </svg>
  );
}

export function PromptPayCartoonLogo({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={`${className} shrink-0`} fill="none" aria-label="PromptPay">
      <rect x="2" y="2" width="44" height="44" rx="14" fill="#E0F2FE" stroke="#4A3B52" strokeWidth="3" />
      <rect x="9" y="12" width="30" height="24" rx="7" fill="#004C8C" />
      <path d="M15 24 H28 M24 19 L30 24 L24 29" stroke="#7CC6FE" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="34" cy="17" r="3" fill="#FFD166" />
    </svg>
  );
}
