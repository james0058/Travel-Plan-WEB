import QRCode from "qrcode";

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, "0");
  return `${id}${len}${value}`;
}

function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function normalizePromptPayTarget(raw: string): {
  type: "mobile" | "nid" | "ewallet" | null;
  formatted: string;
  display: string;
} {
  const digits = String(raw || "").replace(/[^0-9]/g, "");
  if (/^0\d{9}$/.test(digits)) {
    return {
      type: "mobile",
      formatted: `0066${digits.slice(1)}`,
      display: `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`,
    };
  }
  if (/^66\d{9}$/.test(digits)) {
    const local = `0${digits.slice(2)}`;
    return {
      type: "mobile",
      formatted: `0066${digits.slice(2)}`,
      display: `${local.slice(0, 3)}-${local.slice(3, 6)}-${local.slice(6)}`,
    };
  }
  if (/^\d{13}$/.test(digits)) {
    return {
      type: "nid",
      formatted: digits,
      display: digits,
    };
  }
  if (/^\d{15}$/.test(digits)) {
    return {
      type: "ewallet",
      formatted: digits,
      display: digits,
    };
  }
  return { type: null, formatted: "", display: raw.trim() };
}

export function buildPromptPayPayload(target: string, amount?: number): string | null {
  const norm = normalizePromptPayTarget(target);
  if (!norm.type) return null;

  const subTag =
    norm.type === "mobile" ? "01" : norm.type === "nid" ? "02" : "03";

  const merchantAccountInfo = tlv(
    "29",
    tlv("00", "A000000677010111") + tlv(subTag, norm.formatted)
  );

  const hasAmount = typeof amount === "number" && Number.isFinite(amount) && amount > 0;
  const parts = [
    tlv("00", "01"), // Payload Format Indicator
    tlv("01", hasAmount ? "12" : "11"), // 12 = Dynamic/with amount, 11 = Static
    merchantAccountInfo,
    tlv("53", "764"), // THB
    hasAmount ? tlv("54", amount.toFixed(2)) : "",
    tlv("58", "TH"),
  ].join("");

  const withCrcPrefix = `${parts}6304`;
  return `${withCrcPrefix}${crc16Ccitt(withCrcPrefix)}`;
}

export async function generatePromptPayQrDataUrl(
  target: string,
  amount?: number
): Promise<string | null> {
  const payload = buildPromptPayPayload(target, amount);
  if (!payload) return null;
  return QRCode.toDataURL(payload, {
    width: 360,
    margin: 2,
    color: {
      dark: "#4A3B52",
      light: "#FFFFFF",
    },
  });
}

/**
 * Compresses a user-uploaded QR Code image while keeping sharp contrast
 * so banking apps scan reliably, then uploads to /api/media.
 */
export async function compressAndUploadQrFile(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxDim = 640;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(120, Math.round(bitmap.width * scale));
  const h = Math.max(120, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("เบราว์เซอร์ไม่รองรับ Canvas");
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);

  const dataUrl = canvas.toDataURL("image/png");
  const base64 = dataUrl.split(",")[1] || "";

  const res = await fetch("/api/media", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      filename: `qr_${Date.now()}.png`,
      mimeType: "image/png",
      dataBase64: base64,
    }),
  });
  if (!res.ok) {
    throw new Error("อัปโหลดรูป QR Code ไม่สำเร็จ");
  }
  const data = (await res.json()) as { url?: string };
  if (!data.url) throw new Error("ไม่พบลิงก์ QR Code ที่อัปโหลด");
  return data.url;
}
