import { NextResponse } from "next/server";
import {
  encryptDriveToken,
  ensureGoogleDriveFolder,
  exchangeGoogleAuthCode,
} from "@/lib/drive/drive-crypto";
import {
  readLocalPhotoStore,
  writeLocalPhotoStore,
} from "@/lib/drive/docker-drive-store";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      code?: string;
      userId?: string;
      userEmail?: string;
    };
    const code = String(body.code || "").trim();
    const userId = String(body.userId || "").trim();
    const userEmail = String(body.userEmail || "").trim().toLowerCase();

    if (!code || !userId) {
      return NextResponse.json(
        { error: "Missing OAuth code or userId" },
        { status: 400 }
      );
    }

    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";
    const encKey = process.env.TOKEN_ENCRYPTION_KEY || "";

    if (!clientId || !clientSecret || !encKey) {
      return NextResponse.json(
        {
          error:
            "ยังไม่ได้ตั้งค่า GOOGLE_CLIENT_SECRET หรือ TOKEN_ENCRYPTION_KEY บนเซิร์ฟเวอร์",
          code: "MISSING_DRIVE_SECRET",
        },
        { status: 503 }
      );
    }

    const tokens = await exchangeGoogleAuthCode({
      code,
      clientId,
      clientSecret,
    });

    const store = readLocalPhotoStore();
    const existing = store.driveTokens[userId];
    const refreshToken = tokens.refreshToken;
    if (!refreshToken && !existing?.encryptedRefreshToken) {
      return NextResponse.json(
        {
          error:
            "Google ไม่ได้ส่ง Refresh Token กลับมา กรุณากดอนุญาตใหม่อีกครั้ง (prompt=consent)",
        },
        { status: 400 }
      );
    }

    const encryptedRefreshToken = refreshToken
      ? await encryptDriveToken(refreshToken, encKey)
      : existing.encryptedRefreshToken;

    const rootFolderId = await ensureGoogleDriveFolder({
      accessToken: tokens.accessToken,
      name: "PuffyTrip",
    });

    store.driveTokens[userId] = {
      userId,
      googleEmail: userEmail || existing?.googleEmail || "",
      encryptedRefreshToken,
      rootFolderId,
      status: "connected",
      updatedAt: new Date().toISOString(),
    };
    writeLocalPhotoStore(store);

    return NextResponse.json({
      ok: true,
      connected: true,
      googleEmail: store.driveTokens[userId].googleEmail,
      rootFolderId,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "ไม่สามารถเชื่อมต่อ Google Drive ได้",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const userId = String(searchParams.get("userId") || "").trim();
  if (!userId) {
    return NextResponse.json({ error: "Missing userId" }, { status: 400 });
  }
  const store = readLocalPhotoStore();
  if (store.driveTokens[userId]) {
    delete store.driveTokens[userId];
    writeLocalPhotoStore(store);
  }
  return NextResponse.json({ ok: true, connected: false });
}
