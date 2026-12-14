import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const MEDIA_DIR = path.join(process.cwd(), ".data", "media");
const MAX_MEDIA_BYTES = 2 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      filename?: string;
      mimeType?: string;
      dataBase64?: string;
    };
    const rawB64 = String(body.dataBase64 || "").replace(/^data:[^;]+;base64,/, "");
    if (!rawB64) {
      return NextResponse.json({ error: "Missing media data" }, { status: 400 });
    }

    const buffer = Buffer.from(rawB64, "base64");
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_MEDIA_BYTES) {
      return NextResponse.json(
        { error: "ไฟล์มีขนาดใหญ่เกินกำหนด" },
        { status: 413 }
      );
    }

    const safeName = `${Date.now()}_${String(body.filename || "cover.webp").replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    if (!fs.existsSync(MEDIA_DIR)) {
      fs.mkdirSync(MEDIA_DIR, { recursive: true });
    }
    fs.writeFileSync(path.join(MEDIA_DIR, safeName), buffer);

    return NextResponse.json({
      ok: true,
      url: `/api/media/${safeName}`,
      sizeBytes: buffer.byteLength,
    });
  } catch {
    return NextResponse.json({ error: "Cannot save media" }, { status: 500 });
  }
}
