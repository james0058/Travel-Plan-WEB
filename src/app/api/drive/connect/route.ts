import { NextResponse } from "next/server";
import { getVerifiedSessionFromRequest } from "@/lib/auth/session";
import { d1First, d1Query, isD1Configured } from "@/lib/cloudflare/d1-client";
import {
  encryptDriveToken,
  ensureGoogleDriveFolder,
  exchangeGoogleAuthCode,
} from "@/lib/drive/drive-crypto";
import {
  readLocalPhotoStore,
  writeLocalPhotoStore,
} from "@/lib/drive/docker-drive-store";
import {
  logBlockedRequest,
  recordRequestTrace,
} from "@/lib/security/access-logger";

export async function POST(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    await logBlockedRequest(request, 401, "Unauthenticated Drive connect");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  void recordRequestTrace({
    request,
    session,
    action: "api_access",
    statusCode: 200,
    detail: "เชื่อมต่อ Google Drive (/api/drive/connect)",
    writeActivityRow: true,
    throttleMs: 0,
  });
  try {
    const body = (await request.json()) as {
      code?: string;
    };
    const code = String(body.code || "").trim();
    const userId = session.uid;
    const userEmail = session.email;

    if (!code) {
      return NextResponse.json(
        { error: "Missing OAuth code" },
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

    if (isD1Configured()) {
      const existing = await d1First<{
        encrypted_refresh_token: string;
        google_email: string;
      }>(
        "SELECT encrypted_refresh_token, google_email FROM user_drive_tokens WHERE user_id = ?",
        [userId]
      );
      if (!tokens.refreshToken && !existing?.encrypted_refresh_token) {
        return NextResponse.json(
          {
            error:
              "Google ไม่ได้ส่ง Refresh Token กลับมา กรุณากดอนุญาตใหม่อีกครั้ง (prompt=consent)",
          },
          { status: 400 }
        );
      }
      const encryptedRefreshToken = tokens.refreshToken
        ? await encryptDriveToken(tokens.refreshToken, encKey)
        : existing!.encrypted_refresh_token;
      const rootFolderId = await ensureGoogleDriveFolder({
        accessToken: tokens.accessToken,
        name: "PuffyTrip",
      });
      const finalEmail = userEmail || existing?.google_email || "";
      await d1Query(
        "INSERT OR REPLACE INTO user_drive_tokens (user_id, google_email, encrypted_refresh_token, root_folder_id, status, updated_at) VALUES (?, ?, ?, ?, 'connected', ?)",
        [
          userId,
          finalEmail,
          encryptedRefreshToken,
          rootFolderId,
          new Date().toISOString(),
        ]
      );
      return NextResponse.json({
        ok: true,
        connected: true,
        googleEmail: finalEmail,
        rootFolderId,
      });
    }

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
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = session.uid;
  if (isD1Configured()) {
    await d1Query("DELETE FROM user_drive_tokens WHERE user_id = ?", [userId]);
    return NextResponse.json({ ok: true, connected: false });
  }
  const store = readLocalPhotoStore();
  if (store.driveTokens[userId]) {
    delete store.driveTokens[userId];
    writeLocalPhotoStore(store);
  }
  return NextResponse.json({ ok: true, connected: false });
}
