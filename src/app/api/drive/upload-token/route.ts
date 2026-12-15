import { NextResponse } from "next/server";
import { getVerifiedSessionFromRequest } from "@/lib/auth/session";
import { d1First, d1Query, isD1Configured } from "@/lib/cloudflare/d1-client";
import { isTripMemberD1 } from "@/lib/cloudflare/d1-sync";
import {
  decryptDriveToken,
  ensureGoogleDriveFolder,
  refreshGoogleAccessToken,
} from "@/lib/drive/drive-crypto";
import {
  isUserMemberOfTripDocker,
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
    await logBlockedRequest(request, 401, "Unauthenticated Drive upload token");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = (await request.json()) as {
      tripId?: string;
      tripTitle?: string;
    };
    const userId = session.uid;
    const tripId = String(body.tripId || "").trim();
    const tripTitle = String(body.tripTitle || "Trip").trim();

    if (!tripId) {
      return NextResponse.json({ error: "Missing tripId" }, { status: 400 });
    }

    const isMember = isD1Configured()
      ? await isTripMemberD1(tripId, userId)
      : isUserMemberOfTripDocker(tripId, userId);
    if (!isMember) {
      await logBlockedRequest(request, 403, `Non-member Drive upload token (${tripId})`, session);
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    void recordRequestTrace({
      request,
      session,
      action: "api_access",
      statusCode: 200,
      writeActivityRow: false,
      traceMinIntervalMs: 30_000,
    });

    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";
    const encKey = process.env.TOKEN_ENCRYPTION_KEY || "";
    if (!clientId || !clientSecret || !encKey) {
      return NextResponse.json(
        { error: "Drive secret not configured" },
        { status: 503 }
      );
    }

    if (isD1Configured()) {
      const rec = await d1First<{
        encrypted_refresh_token: string;
        root_folder_id: string;
        status: string;
      }>(
        "SELECT encrypted_refresh_token, root_folder_id, status FROM user_drive_tokens WHERE user_id = ?",
        [userId]
      );
      if (!rec || rec.status !== "connected") {
        return NextResponse.json({ error: "DRIVE_NOT_CONNECTED" }, { status: 401 });
      }
      const refreshToken = await decryptDriveToken(
        rec.encrypted_refresh_token,
        encKey
      );
      const { accessToken, expiresIn } = await refreshGoogleAccessToken({
        refreshToken,
        clientId,
        clientSecret,
      });

      let rootFolderId = rec.root_folder_id;
      if (!rootFolderId) {
        rootFolderId = await ensureGoogleDriveFolder({
          accessToken,
          name: "PuffyTrip",
        });
        await d1Query(
          "UPDATE user_drive_tokens SET root_folder_id = ?, updated_at = ? WHERE user_id = ?",
          [rootFolderId, new Date().toISOString(), userId]
        );
      }
      const folderId = await ensureGoogleDriveFolder({
        accessToken,
        name: tripTitle.slice(0, 80) || "PuffyTrip Album",
        parentId: rootFolderId,
      });
      return NextResponse.json({ accessToken, folderId, expiresIn });
    }

    const store = readLocalPhotoStore();
    const rec = store.driveTokens[userId];
    if (!rec || rec.status !== "connected") {
      return NextResponse.json({ error: "DRIVE_NOT_CONNECTED" }, { status: 401 });
    }

    const refreshToken = await decryptDriveToken(
      rec.encryptedRefreshToken,
      encKey
    );
    const { accessToken, expiresIn } = await refreshGoogleAccessToken({
      refreshToken,
      clientId,
      clientSecret,
    });

    let rootFolderId = rec.rootFolderId;
    if (!rootFolderId) {
      rootFolderId = await ensureGoogleDriveFolder({
        accessToken,
        name: "PuffyTrip",
      });
      rec.rootFolderId = rootFolderId;
      rec.updatedAt = new Date().toISOString();
      writeLocalPhotoStore(store);
    }

    const folderId = await ensureGoogleDriveFolder({
      accessToken,
      name: tripTitle.slice(0, 80) || "PuffyTrip Album",
      parentId: rootFolderId,
    });

    return NextResponse.json({
      accessToken,
      folderId,
      expiresIn,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to prepare Drive upload",
      },
      { status: 500 }
    );
  }
}
