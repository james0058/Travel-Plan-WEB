import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getVerifiedSessionFromRequest } from "@/lib/auth/session";
import { d1Batch, isD1Configured, type D1Statement } from "@/lib/cloudflare/d1-client";
import {
  logBlockedRequest,
  recordRequestTrace,
} from "@/lib/security/access-logger";

const MEDIA_DIR = path.join(process.cwd(), ".data", "media");
const MAX_MEDIA_BYTES = 2 * 1024 * 1024;
const CHUNK_CHAR_LIMIT = 700000;

export async function POST(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    await logBlockedRequest(request, 401, "Unauthenticated media upload");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  void recordRequestTrace({
    request,
    session,
    action: "api_access",
    statusCode: 200,
    detail: "อัปโหลดไฟล์สื่อ (/api/media)",
    writeActivityRow: true,
    throttleMs: 0,
  });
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

    const mimeType = String(body.mimeType || "image/jpeg").trim().toLowerCase();
    if (!/^image\/(jpeg|jpg|png|webp|gif)$/.test(mimeType)) {
      return NextResponse.json(
        { error: "อนุญาตเฉพาะไฟล์รูปภาพเท่านั้น" },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(rawB64, "base64");
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_MEDIA_BYTES) {
      return NextResponse.json(
        { error: "ไฟล์มีขนาดใหญ่เกินกำหนด (สูงสุด ~2 MB)" },
        { status: 413 }
      );
    }

    const safeName = `${Date.now()}_${String(body.filename || "cover.webp").replace(/[^a-zA-Z0-9._-]/g, "_")}`;

    if (isD1Configured()) {
      const createdAt = new Date().toISOString();
      const stmts: D1Statement[] = [
        {
          sql: "INSERT OR REPLACE INTO media_files (filename, mime_type, size_bytes, created_at) VALUES (?, ?, ?, ?)",
          params: [safeName, mimeType, buffer.byteLength, createdAt],
        },
        {
          sql: "DELETE FROM media_chunks WHERE filename = ?",
          params: [safeName],
        },
      ];
      let idx = 0;
      for (let i = 0; i < rawB64.length; i += CHUNK_CHAR_LIMIT) {
        stmts.push({
          sql: "INSERT INTO media_chunks (filename, chunk_index, data_b64) VALUES (?, ?, ?)",
          params: [safeName, idx++, rawB64.slice(i, i + CHUNK_CHAR_LIMIT)],
        });
      }
      await d1Batch(stmts);
      return NextResponse.json({
        ok: true,
        url: `/api/media/${safeName}`,
        sizeBytes: buffer.byteLength,
      });
    }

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
