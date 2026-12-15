import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { d1First, d1Query, isD1Configured } from "@/lib/cloudflare/d1-client";

const MEDIA_DIR = path.join(process.cwd(), ".data", "media");

function detectMime(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".gif")) return "image/gif";
  return "application/octet-stream";
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const safeName = path.basename(filename || "").replace(/[^a-zA-Z0-9._-]/g, "_");
  if (!safeName) {
    return new NextResponse("Not found", { status: 404 });
  }

  if (isD1Configured()) {
    const meta = await d1First<{ mime_type: string }>(
      "SELECT mime_type FROM media_files WHERE filename = ?",
      [safeName]
    );
    if (!meta) {
      return new NextResponse("Not found", { status: 404 });
    }
    const chunks = await d1Query<{ data_b64: string }>(
      "SELECT data_b64 FROM media_chunks WHERE filename = ? ORDER BY chunk_index ASC",
      [safeName]
    );
    const b64 = (chunks.results || []).map((r) => r.data_b64).join("");
    const bytes = Buffer.from(b64, "base64");
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": meta.mime_type || detectMime(safeName),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const filePath = path.join(MEDIA_DIR, safeName);
  if (!fs.existsSync(filePath)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const bytes = fs.readFileSync(filePath);
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": detectMime(safeName),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
