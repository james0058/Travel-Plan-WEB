import { NextResponse } from "next/server";
import { getVerifiedSessionFromRequest } from "@/lib/auth/session";
import { searchPlacesByName } from "@/lib/maps/google-place-search";
import {
  logBlockedRequest,
  recordRequestTrace,
} from "@/lib/security/access-logger";

export async function POST(req: Request) {
  const session = getVerifiedSessionFromRequest(req);
  if (!session) {
    await logBlockedRequest(req, 401, "Unauthenticated search-places");
    return NextResponse.json(
      { error: "Unauthorized", results: [] },
      { status: 401 }
    );
  }
  void recordRequestTrace({
    request: req,
    session,
    action: "api_access",
    statusCode: 200,
    writeActivityRow: false,
    traceMinIntervalMs: 30_000,
  });
  try {
    const body = (await req.json()) as { query?: string };
    const query = String(body.query || "").trim();
    if (query.length < 2) {
      return NextResponse.json(
        { error: "กรุณาพิมพ์ชื่อสถานที่อย่างน้อย 2 ตัวอักษร", results: [] },
        { status: 400 }
      );
    }
    const results = await searchPlacesByName(query);
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json(
      { error: "ค้นหาสถานที่ชั่วคราวไม่สำเร็จ", results: [] },
      { status: 500 }
    );
  }
}
