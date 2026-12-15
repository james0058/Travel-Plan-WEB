import { NextResponse, connection } from "next/server";
import { isD1Configured } from "@/lib/cloudflare/d1-client";
import { buildPublicRecapD1 } from "@/lib/cloudflare/d1-sync";
import { buildPublicRecapDocker } from "@/lib/drive/docker-drive-store";

export async function GET(request: Request) {
  await connection();
  const { searchParams } = new URL(request.url);
  const token = String(searchParams.get("token") || "").trim();
  if (!token) {
    return NextResponse.json({ error: "Missing share token" }, { status: 400 });
  }
  const recap = isD1Configured()
    ? await buildPublicRecapD1(token)
    : buildPublicRecapDocker(token);
  if (!recap) {
    return NextResponse.json(
      { error: "ไม่พบหน้าสรุปทริป หรือปิดการแชร์ไว้แล้ว" },
      { status: 404 }
    );
  }
  return NextResponse.json(recap);
}
