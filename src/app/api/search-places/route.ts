import { NextResponse } from "next/server";
import { searchPlacesByName } from "@/lib/maps/google-place-search";

export async function POST(req: Request) {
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
