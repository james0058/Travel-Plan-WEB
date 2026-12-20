export interface UploadImageResult {
  url: string | null;
  error?: string;
}

/**
 * Compress an image file client-side (max 1000px, JPEG 0.82) and upload to /api/media.
 * Returns { url, error }.
 */
export async function compressAndUploadImage(
  file: File,
  prefix = "place"
): Promise<UploadImageResult> {
  try {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = dataUrl;
    });

    const maxDim = 1000;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }

    const compressed = canvas.toDataURL("image/jpeg", 0.82);
    const res = await fetch("/api/media", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: `${prefix}_${Date.now()}.jpg`,
        mimeType: "image/jpeg",
        dataBase64: compressed,
      }),
    });
    const json = (await res.json().catch(() => null)) as {
      url?: string;
      error?: string;
    } | null;

    if (res.ok && json?.url) {
      return { url: String(json.url) };
    }
    return {
      url: null,
      error: String(json?.error || "อัปโหลดรูปไม่สำเร็จ"),
    };
  } catch {
    return {
      url: null,
      error: "ไม่สามารถประมวลผลหรืออัปโหลดรูปได้",
    };
  }
}
