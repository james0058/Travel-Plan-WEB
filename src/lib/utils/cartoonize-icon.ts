"use client";

import { compressCoverImage } from "@/lib/utils/image-compress";

const ICON_SIZE = 192;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("ไม่สามารถโหลดรูปภาพสำหรับวาดการ์ตูนได้"));
    img.src = src;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), mimeType, quality));
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const str = String(reader.result || "");
      const idx = str.indexOf(",");
      resolve(idx >= 0 ? str.slice(idx + 1) : str);
    };
    reader.onerror = () => reject(new Error("ไม่สามารถอ่านข้อมูลไอคอนได้"));
    reader.readAsDataURL(blob);
  });
}

/**
 * Converts a photo (data URL or File) into a compact 192x192 pastel cel-shaded cartoon icon
 * with comic plum outlines, then uploads it to /api/media.
 */
export async function cartoonizeAndUploadIcon(
  source: string | File,
  filenameHint: string = "place-icon"
): Promise<string> {
  const objectUrl = typeof source === "string" ? null : URL.createObjectURL(source);
  try {
    const img = await loadImage(objectUrl || (source as string));
    const sw = img.naturalWidth || img.width || ICON_SIZE;
    const sh = img.naturalHeight || img.height || ICON_SIZE;

    // Center-crop square source region
    const side = Math.min(sw, sh);
    const sx = Math.floor((sw - side) / 2);
    const sy = Math.floor((sh - side) / 2);

    // 1. Pre-smooth via half-res bounce + vibrant pastel filter
    const half = document.createElement("canvas");
    half.width = ICON_SIZE / 2;
    half.height = ICON_SIZE / 2;
    const hctx = half.getContext("2d");
    if (!hctx) throw new Error("Canvas unsupported");
    hctx.filter = "saturate(1.38) contrast(1.1) brightness(1.06)";
    hctx.drawImage(img, sx, sy, side, side, 0, 0, half.width, half.height);

    const canvas = document.createElement("canvas");
    canvas.width = ICON_SIZE;
    canvas.height = ICON_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unsupported");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(half, 0, 0, ICON_SIZE, ICON_SIZE);

    const imgData = ctx.getImageData(0, 0, ICON_SIZE, ICON_SIZE);
    const srcPx = imgData.data;
    const outPx = new Uint8ClampedArray(srcPx);

    const lum = new Float32Array(ICON_SIZE * ICON_SIZE);
    for (let i = 0, p = 0; i < srcPx.length; i += 4, p++) {
      lum[p] = 0.299 * srcPx[i] + 0.587 * srcPx[i + 1] + 0.114 * srcPx[i + 2];
    }

    // 2. Soft cel-shading + comic ink outline (#4A3B52)
    const step = 28;
    for (let y = 1; y < ICON_SIZE - 1; y++) {
      for (let x = 1; x < ICON_SIZE - 1; x++) {
        const p = y * ICON_SIZE + x;
        const idx = p * 4;

        // Soft quantized color block blended 75% cel + 25% smooth
        const qr = Math.round(srcPx[idx] / step) * step;
        const qg = Math.round(srcPx[idx + 1] / step) * step;
        const qb = Math.round(srcPx[idx + 2] / step) * step;
        let r = srcPx[idx] * 0.25 + qr * 0.75;
        let g = srcPx[idx + 1] * 0.25 + qg * 0.75;
        let b = srcPx[idx + 2] * 0.25 + qb * 0.75;

        // Sobel gradient for cartoon outlines
        const gx =
          -lum[p - ICON_SIZE - 1] +
          lum[p - ICON_SIZE + 1] -
          2 * lum[p - 1] +
          2 * lum[p + 1] -
          lum[p + ICON_SIZE - 1] +
          lum[p + ICON_SIZE + 1];
        const gy =
          -lum[p - ICON_SIZE - 1] -
          2 * lum[p - ICON_SIZE] -
          lum[p - ICON_SIZE + 1] +
          lum[p + ICON_SIZE - 1] +
          2 * lum[p + ICON_SIZE] +
          lum[p + ICON_SIZE + 1];
        const grad = Math.hypot(gx, gy);

        if (grad > 95) {
          const edgeAlpha = Math.min(0.75, (grad - 95) / 145);
          r = r * (1 - edgeAlpha) + 74 * edgeAlpha;
          g = g * (1 - edgeAlpha) + 59 * edgeAlpha;
          b = b * (1 - edgeAlpha) + 82 * edgeAlpha;
        }

        outPx[idx] = Math.min(255, Math.max(0, r));
        outPx[idx + 1] = Math.min(255, Math.max(0, g));
        outPx[idx + 2] = Math.min(255, Math.max(0, b));
      }
    }

    imgData.data.set(outPx);
    ctx.putImageData(imgData, 0, 0);

    let blob = await canvasToBlob(canvas, "image/webp", 0.86);
    let mime = "image/webp";
    if (!blob || blob.type !== "image/webp") {
      blob = await canvasToBlob(canvas, "image/jpeg", 0.86);
      mime = "image/jpeg";
    }
    if (!blob) {
      throw new Error("ไม่สามารถสร้างไฟล์ไอคอนได้");
    }

    const base64 = await blobToBase64(blob);
    const safeHint = filenameHint.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "icon";
    const ext = mime === "image/webp" ? "webp" : "jpg";
    const res = await fetch("/api/media", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: `${safeHint}_cartoon.${ext}`,
        mimeType: mime,
        dataBase64: base64,
      }),
    });
    const data = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !data.url) {
      throw new Error(data.error || "อัปโหลดไอคอนไม่สำเร็จ");
    }
    return data.url;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Saves a crisp 192x192 real place photo thumbnail (center-cropped) to /api/media.
 */
export async function compressRealPhotoAndUpload(
  source: string | File,
  filenameHint: string = "place-photo"
): Promise<string> {
  const objectUrl = typeof source === "string" ? null : URL.createObjectURL(source);
  try {
    const img = await loadImage(objectUrl || (source as string));
    const sw = img.naturalWidth || img.width || ICON_SIZE;
    const sh = img.naturalHeight || img.height || ICON_SIZE;
    const side = Math.min(sw, sh);
    const sx = Math.floor((sw - side) / 2);
    const sy = Math.floor((sh - side) / 2);

    const canvas = document.createElement("canvas");
    canvas.width = ICON_SIZE;
    canvas.height = ICON_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unsupported");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, side, side, 0, 0, ICON_SIZE, ICON_SIZE);

    let blob = await canvasToBlob(canvas, "image/webp", 0.86);
    let mime = "image/webp";
    if (!blob || blob.type !== "image/webp") {
      blob = await canvasToBlob(canvas, "image/jpeg", 0.86);
      mime = "image/jpeg";
    }
    if (!blob) throw new Error("ไม่สามารถบีบอัดรูปสถานที่ได้");

    const base64 = await blobToBase64(blob);
    const safeHint = filenameHint.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "place";
    const ext = mime === "image/webp" ? "webp" : "jpg";
    const res = await fetch("/api/media", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: `${safeHint}_real.${ext}`,
        mimeType: mime,
        dataBase64: base64,
      }),
    });
    const data = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !data.url) {
      throw new Error(data.error || "อัปโหลดรูปสถานที่ไม่สำเร็จ");
    }
    return data.url;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Uploads a user-chosen custom icon image compressed <= 512 KB (without cartoonizing if they want raw icon).
 */
export async function uploadCustomIconFile(file: File): Promise<string> {
  const compressed = await compressCoverImage(file, 256 * 1024);
  const res = await fetch("/api/media", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      filename: compressed.filename,
      mimeType: compressed.mimeType,
      dataBase64: compressed.dataBase64,
    }),
  });
  const data = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || "อัปโหลดไอคอนไม่สำเร็จ");
  }
  return data.url;
}
