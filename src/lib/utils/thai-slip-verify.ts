"use client";

import jsQR from "jsqr";
import type { ExpensePaymentProofStatus, TripExpense } from "@/types/trip";

export const BOT_BANK_NAMES: Record<string, string> = {
  "002": "ธ.กรุงเทพ",
  "004": "ธ.กสิกรไทย (K+)",
  "006": "ธ.กรุงไทย",
  "011": "ทีเอ็มบีธนชาต (ttb)",
  "014": "ธ.ไทยพาณิชย์ (SCB)",
  "022": "CIMB Thai",
  "024": "UOB",
  "025": "ธ.กรุงศรี",
  "030": "ธ.ออมสิน",
  "033": "ธอส.",
  "034": "ธ.ก.ส.",
  "069": "เกียรตินาคินภัทร",
  "073": "LH Bank",
};

function crc16Ccitt(data: string): string {
  let crc = 0xffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data.charCodeAt(i) << 8;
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

function parseTlvMap(raw: string): Map<string, string> {
  const map = new Map<string, string>();
  let idx = 0;
  while (idx + 4 <= raw.length) {
    const tag = raw.slice(idx, idx + 2);
    const len = Number.parseInt(raw.slice(idx + 2, idx + 4), 10);
    if (!Number.isFinite(len) || len < 0 || idx + 4 + len > raw.length) break;
    map.set(tag, raw.slice(idx + 4, idx + 4 + len));
    idx += 4 + len;
  }
  return map;
}

export interface ParsedSlipQr {
  qrValid: boolean;
  rawPayload?: string;
  sendingBankCode?: string;
  sendingBankName?: string;
  transRef?: string;
}

export function parseThaiSlipQrPayload(raw: string): ParsedSlipQr {
  const trimmed = raw.trim();
  if (trimmed.length < 16) return { qrValid: false };

  const crcIdx = trimmed.indexOf("9104");
  if (crcIdx >= 0 && crcIdx + 8 === trimmed.length) {
    const expectedCrc = trimmed.slice(crcIdx + 4).toUpperCase();
    const computedCrc = crc16Ccitt(trimmed.slice(0, crcIdx + 4));
    if (expectedCrc !== computedCrc) {
      return { qrValid: false };
    }
  }

  const root = parseTlvMap(trimmed);
  const tag00 = root.get("00");
  if (!tag00) return { qrValid: false };

  const nested = parseTlvMap(tag00);
  if (nested.get("00") !== "000001") {
    return { qrValid: false };
  }

  const sendingBankCode = nested.get("01") || undefined;
  const transRef = nested.get("02") || undefined;
  const sendingBankName = sendingBankCode
    ? BOT_BANK_NAMES[sendingBankCode] || `ธนาคาร (${sendingBankCode})`
    : undefined;

  return {
    qrValid: Boolean(transRef),
    rawPayload: trimmed,
    sendingBankCode,
    sendingBankName,
    transRef,
  };
}

function tryJsQrOnRegion(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  sw: number,
  sh: number
): string | null {
  const imgData = ctx.getImageData(sx, sy, sw, sh);
  const decoded = jsQR(imgData.data, sw, sh, {
    inversionAttempts: "attemptBoth",
  });
  return decoded?.data || null;
}

export async function scanQrFromSlipImage(file: File): Promise<ParsedSlipQr> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objectUrl;
    });

    const maxDim = 1200;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { qrValid: false };
    ctx.drawImage(img, 0, 0, w, h);

    // 1. Full image
    let raw = tryJsQrOnRegion(ctx, 0, 0, w, h);

    // 2. Bottom-right 45%x45% (SCB, K+, BBL)
    if (!raw) {
      const cw = Math.max(1, Math.round(w * 0.45));
      const ch = Math.max(1, Math.round(h * 0.45));
      raw = tryJsQrOnRegion(ctx, w - cw, h - ch, cw, ch);
    }

    // 3. Top-right 45%x45% (KTB)
    if (!raw) {
      const cw = Math.max(1, Math.round(w * 0.45));
      const ch = Math.max(1, Math.round(h * 0.45));
      raw = tryJsQrOnRegion(ctx, w - cw, 0, cw, ch);
    }

    if (!raw) return { qrValid: false };
    return parseThaiSlipQrPayload(raw);
  } catch {
    return { qrValid: false };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface SlipOcrFields {
  senderName?: string;
  receiverName?: string;
  senderAccount?: string;
  detectedAmount?: number;
  transferTimeText?: string;
}

export async function extractSlipTextWithOcr(file: File): Promise<SlipOcrFields> {
  try {
    const Tesseract = await import("tesseract.js");
    const result = await Tesseract.recognize(file, "tha+eng");
    const text = String(result?.data?.text || "");
    if (!text.trim()) return {};

    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    // 1. Amount (prefer line with จำนวน / บาท / THB, skip 0.00 fee lines)
    let detectedAmount: number | undefined;
    for (const line of lines) {
      if (/ค่าธรรมเนียม|fee/i.test(line)) continue;
      if (/จำนวน|บาท|THB/i.test(line)) {
        const m = line.match(/(\d{1,3}(?:,\d{3})*(?:\.\d{2})?|\d+\.\d{2})/);
        if (m) {
          const val = Number.parseFloat(m[1].replace(/,/g, ""));
          if (Number.isFinite(val) && val > 0) {
            detectedAmount = val;
            break;
          }
        }
      }
    }
    if (detectedAmount === undefined) {
      for (const line of lines) {
        if (/ค่าธรรมเนียม|fee/i.test(line)) continue;
        const m = line.match(/\b(\d{1,3}(?:,\d{3})*\.\d{2})\b/);
        if (m) {
          const val = Number.parseFloat(m[1].replace(/,/g, ""));
          if (Number.isFinite(val) && val > 0) {
            detectedAmount = val;
            break;
          }
        }
      }
    }

    // 2. Transfer time
    let transferTimeText: string | undefined;
    const timeRegex =
      /\d{1,2}\s*(?:ม\.ค\.|ก\.พ\.|มี\.ค\.|เม\.ย\.|พ\.ค\.|มิ\.ย\.|ก\.ค\.|ส\.ค\.|ก\.ย\.|ต\.ค\.|พ\.ย\.|ธ\.ค\.)\s*\d{2,4}[^\n]{0,16}\d{1,2}:\d{2}(?:\s*น\.)?/;
    const timeMatch = text.match(timeRegex);
    if (timeMatch) {
      transferTimeText = timeMatch[0].replace(/\s+/g, " ").trim();
    }

    // 3. Sender account (first masked account number)
    let senderAccount: string | undefined;
    const accMatch = text.match(
      /(?:[xX]{2,4}[-.\s]?){1,3}[xX\d]{2,5}[-.\s]?[xX\d]{1,4}|\d{3}-\d-[xX]{3}\d{3}/
    );
    if (accMatch) {
      senderAccount = accMatch[0].trim();
    }

    // 4. Sender name (first name line with Thai/Eng title or after จาก)
    let senderName: string | undefined;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const titleMatch = line.match(
        /(?:นาย|นาง|น\.ส\.|MR\.|MS\.|MRS\.)\s*[ก-ฮะ-์A-Za-z.\s]{2,}/i
      );
      if (titleMatch) {
        senderName = titleMatch[0].replace(/\s+/g, " ").trim();
        break;
      }
      if (/^จาก$/i.test(line) && lines[i + 1]) {
        senderName = lines[i + 1].replace(/\s+/g, " ").trim();
        break;
      }
    }

    return { senderName, senderAccount, detectedAmount, transferTimeText };
  } catch {
    return {};
  }
}

export function findDuplicateSlipRef(
  expenses: TripExpense[],
  transRef: string,
  currentExpenseId: string,
  currentUserId: string
): { expenseTitle: string; userId: string } | null {
  if (!transRef) return null;
  for (const exp of expenses) {
    const proofs = exp.paymentProofs || {};
    for (const [uid, proof] of Object.entries(proofs)) {
      if (proof.status === "rejected") continue;
      if (exp.id === currentExpenseId && uid === currentUserId) continue;
      if (proof.transRef && proof.transRef === transRef) {
        return { expenseTitle: exp.title, userId: uid };
      }
    }
  }
  return null;
}

export interface VerifySlipResult {
  ok: boolean;
  duplicateError?: string;
  status: ExpensePaymentProofStatus;
  qrValid: boolean;
  transRef?: string;
  sendingBankCode?: string;
  sendingBankName?: string;
  senderName?: string;
  receiverName?: string;
  senderAccount?: string;
  detectedAmount?: number;
  transferTimeText?: string;
  note?: string;
}

export async function verifyThaiBankSlip(params: {
  file: File;
  expectedAmount: number;
  expenses: TripExpense[];
  currentExpenseId: string;
  currentUserId: string;
  onStep?: (msg: string) => void;
}): Promise<VerifySlipResult> {
  params.onStep?.("กำลังสแกน QR สลิป...");
  const qr = await scanQrFromSlipImage(params.file);

  if (qr.qrValid && qr.transRef) {
    const dup = findDuplicateSlipRef(
      params.expenses,
      qr.transRef,
      params.currentExpenseId,
      params.currentUserId
    );
    if (dup) {
      return {
        ok: false,
        duplicateError: `สลิปนี้ถูกใช้งานไปแล้วในบิล "${dup.expenseTitle}" (Ref: ${qr.transRef})`,
        status: "rejected",
        qrValid: true,
        transRef: qr.transRef,
        sendingBankCode: qr.sendingBankCode,
        sendingBankName: qr.sendingBankName,
      };
    }
  }

  if (qr.qrValid && qr.rawPayload) {
    params.onStep?.("กำลังตรวจสอบสลิปกับ SlipOK...");
    try {
      const apiRes = await fetch("/api/verify-slip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qrPayload: qr.rawPayload,
          expectedAmount: params.expectedAmount,
        }),
      });
      const apiJson = (await apiRes.json().catch(() => null)) as {
        configured?: boolean;
        verified?: boolean;
        fallback?: boolean;
        code?: number;
        message?: string;
        data?: {
          transRef?: string;
          sendingBankCode?: string;
          senderName?: string;
          receiverName?: string;
          senderAccount?: string;
          detectedAmount?: number;
          transferTimeText?: string;
        };
      } | null;

      if (apiJson?.configured && apiJson.verified && apiJson.data) {
        const d = apiJson.data;
        const bankCode = d.sendingBankCode || qr.sendingBankCode;
        return {
          ok: true,
          status: "auto_verified",
          qrValid: true,
          transRef: d.transRef || qr.transRef,
          sendingBankCode: bankCode,
          sendingBankName: bankCode
            ? BOT_BANK_NAMES[bankCode] || qr.sendingBankName
            : qr.sendingBankName,
          senderName: d.senderName,
          receiverName: d.receiverName,
          senderAccount: d.senderAccount,
          detectedAmount: d.detectedAmount,
          transferTimeText: d.transferTimeText,
          note: "ยืนยันสลิปแท้ผ่าน SlipOK ✓",
        };
      }

      if (apiJson?.configured && !apiJson.verified && !apiJson.fallback) {
        if (apiJson.code === 1012) {
          return {
            ok: false,
            duplicateError:
              apiJson.message || "สลิปนี้ถูกใช้งานไปแล้วในระบบ (SlipOK)",
            status: "rejected",
            qrValid: true,
            transRef: qr.transRef,
            sendingBankCode: qr.sendingBankCode,
            sendingBankName: qr.sendingBankName,
          };
        }
        return {
          ok: true,
          status: "pending_review",
          qrValid: true,
          transRef: qr.transRef,
          sendingBankCode: qr.sendingBankCode,
          sendingBankName: qr.sendingBankName,
          note: apiJson.message || "รอเจ้าของบิลตรวจสอบ (SlipOK)",
        };
      }
    } catch {
      // Fall back to local Mini-QR + OCR
    }
  }

  params.onStep?.("กำลังอ่านรายละเอียดสลิป...");
  const ocr = await extractSlipTextWithOcr(params.file);

  const amountMatches =
    ocr.detectedAmount !== undefined &&
    Math.abs(ocr.detectedAmount - params.expectedAmount) <= 1;

  if (qr.qrValid && amountMatches) {
    return {
      ok: true,
      status: "auto_verified",
      qrValid: true,
      transRef: qr.transRef,
      sendingBankCode: qr.sendingBankCode,
      sendingBankName: qr.sendingBankName,
      senderName: ocr.senderName,
      senderAccount: ocr.senderAccount,
      detectedAmount: ocr.detectedAmount,
      transferTimeText: ocr.transferTimeText,
      note: "ตรวจ QR และยอดเงินอัตโนมัติผ่าน",
    };
  }

  const note = !qr.qrValid
    ? "ไม่พบ QR สลิปธนาคารไทย — รอเจ้าของบิลตรวจสอบ"
    : "ยอดเงินที่อ่านได้ไม่ตรงหรืออ่านไม่ได้ — รอเจ้าของบิลตรวจสอบ";

  return {
    ok: true,
    status: "pending_review",
    qrValid: qr.qrValid,
    transRef: qr.transRef,
    sendingBankCode: qr.sendingBankCode,
    sendingBankName: qr.sendingBankName,
    senderName: ocr.senderName,
    senderAccount: ocr.senderAccount,
    detectedAmount: ocr.detectedAmount,
    transferTimeText: ocr.transferTimeText,
    note,
  };
}
