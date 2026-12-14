import { NextResponse } from "next/server";
import { getServerVapidKeys } from "@/lib/push/docker-push-store";

export async function GET() {
  const { publicKey } = await getServerVapidKeys();
  return NextResponse.json({
    enabled: Boolean(publicKey),
    publicKey,
  });
}
