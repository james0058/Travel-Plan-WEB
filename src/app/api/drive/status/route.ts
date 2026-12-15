import { NextResponse, connection } from "next/server";
import { readLocalPhotoStore } from "@/lib/drive/docker-drive-store";

export async function GET(request: Request) {
  await connection();
  const { searchParams } = new URL(request.url);
  const userId = String(searchParams.get("userId") || "").trim();
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";
  const encKey = process.env.TOKEN_ENCRYPTION_KEY || "";

  const hasClientSecret = Boolean(clientSecret.trim());
  const configured = Boolean(clientId.trim() && hasClientSecret && encKey.trim());

  if (!userId) {
    return NextResponse.json({
      configured,
      hasClientSecret,
      connected: false,
    });
  }

  const store = readLocalPhotoStore();
  const rec = store.driveTokens[userId];
  if (!rec || rec.status !== "connected") {
    return NextResponse.json({
      configured,
      hasClientSecret,
      connected: false,
    });
  }

  return NextResponse.json({
    configured,
    hasClientSecret,
    connected: true,
    googleEmail: rec.googleEmail,
    rootFolderId: rec.rootFolderId,
  });
}
