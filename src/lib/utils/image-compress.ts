export const MAX_COVER_IMAGE_BYTES = 512 * 1024; // 512 KB

export interface CompressedImageResult {
  dataBase64: string;
  mimeType: string;
  filename: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("ไม่สามารถอ่านไฟล์รูปภาพได้"));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("ไฟล์รูปภาพไม่ถูกต้อง"));
    };
    img.src = objectUrl;
  });
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b), mimeType, quality);
  });
}

export async function compressCoverImage(
  file: File,
  maxBytes: number = MAX_COVER_IMAGE_BYTES
): Promise<CompressedImageResult> {
  if (!file.type.startsWith("image/")) {
    throw new Error("กรุณาเลือกไฟล์รูปภาพ (JPG, PNG, WebP, GIF)");
  }

  // Keep small animated GIFs intact under budget
  if (file.type === "image/gif" && file.size <= maxBytes) {
    const dataBase64 = await blobToBase64(file);
    return {
      dataBase64,
      mimeType: "image/gif",
      filename: file.name || "cover.gif",
      originalBytes: file.size,
      compressedBytes: file.size,
      width: 0,
      height: 0,
    };
  }

  const img = await loadImageElement(file);
  const srcWidth = img.naturalWidth || img.width || 800;
  const srcHeight = img.naturalHeight || img.height || 800;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("เบราว์เซอร์ไม่รองรับการย่อรูปภาพ");
  }

  const maxDims = [960, 720, 560, 420];
  const qualities = [0.82, 0.72, 0.6, 0.48, 0.36];
  const baseName = (file.name || "cover").replace(/\.[^.]+$/, "");

  let bestBlob: Blob | null = null;
  let bestMime = "image/webp";
  let outW = srcWidth;
  let outH = srcHeight;

  for (const maxDim of maxDims) {
    const scale = Math.min(1, maxDim / Math.max(srcWidth, srcHeight));
    outW = Math.max(1, Math.round(srcWidth * scale));
    outH = Math.max(1, Math.round(srcHeight * scale));
    canvas.width = outW;
    canvas.height = outH;
    ctx.clearRect(0, 0, outW, outH);
    ctx.drawImage(img, 0, 0, outW, outH);

    for (const q of qualities) {
      let blob = await encodeCanvas(canvas, "image/webp", q);
      let mime = "image/webp";
      if (!blob || (blob.type !== "image/webp" && blob.size > maxBytes)) {
        blob = await encodeCanvas(canvas, "image/jpeg", q);
        mime = "image/jpeg";
      }
      if (blob) {
        bestBlob = blob;
        bestMime = mime;
        if (blob.size <= maxBytes) {
          const dataBase64 = await blobToBase64(blob);
          const ext = mime === "image/webp" ? "webp" : "jpg";
          return {
            dataBase64,
            mimeType: mime,
            filename: `${baseName}.${ext}`,
            originalBytes: file.size,
            compressedBytes: blob.size,
            width: outW,
            height: outH,
          };
        }
      }
    }
  }

  if (!bestBlob) {
    throw new Error("ไม่สามารถบีบอัดรูปภาพได้");
  }
  const dataBase64 = await blobToBase64(bestBlob);
  const ext = bestMime === "image/webp" ? "webp" : "jpg";
  return {
    dataBase64,
    mimeType: bestMime,
    filename: `${baseName}.${ext}`,
    originalBytes: file.size,
    compressedBytes: bestBlob.size,
    width: outW,
    height: outH,
  };
}
