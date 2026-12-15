import { NextResponse, connection } from "next/server";
import { getVerifiedSessionFromRequest } from "@/lib/auth/session";
import { d1First, isD1Configured } from "@/lib/cloudflare/d1-client";
import { readLocalPhotoStore } from "@/lib/drive/docker-drive-store";

export async function GET(request: Request) {
  await connection();
  const session = getVerifiedSessionFromRequest(request);
  const userId = session ? session.uid : "";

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

  if (isD1Configured()) {
    const rec = await d1First<{
      google_email: string;
      root_folder_id: string;
      status: string;
    }>(
      "SELECT google_email, root_folder_id, status FROM user_drive_tokens WHERE user_id = ?",
      [userId]
    );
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
      googleEmail: rec.google_email || "",
      rootFolderId: rec.root_folder_id || "",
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
