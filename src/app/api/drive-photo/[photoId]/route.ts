import { NextResponse, connection } from "next/server";
import { getVerifiedSessionFromRequest } from "@/lib/auth/session";
import { d1First, isD1Configured } from "@/lib/cloudflare/d1-client";
import { isTripMemberD1, mapD1PhotoRow } from "@/lib/cloudflare/d1-sync";
import {
  decryptDriveToken,
  refreshGoogleAccessToken,
} from "@/lib/drive/drive-crypto";
import {
  isUserMemberOfTripDocker,
  readLocalPhotoStore,
} from "@/lib/drive/docker-drive-store";
import { logBlockedRequest } from "@/lib/security/access-logger";

export async function GET(
  request: Request,
  context: { params: Promise<{ photoId: string }> }
) {
  await connection();
  const { photoId } = await context.params;
  const { searchParams } = new URL(request.url);
  const shareToken = String(searchParams.get("shareToken") || "").trim();
  const size = String(searchParams.get("size") || "w800").trim();
  const isDownload = searchParams.get("download") === "1";

  let photo;
  let authorized = false;
  let encryptedRefreshToken = "";

  if (isD1Configured()) {
    const row = await d1First<Record<string, unknown>>(
      "SELECT * FROM trip_photos WHERE id = ?",
      [photoId]
    );
    if (!row) {
      return NextResponse.json({ error: "Photo not found" }, { status: 404 });
    }
    photo = mapD1PhotoRow(row);

    if (shareToken) {
      const share = await d1First<{
        is_enabled: number;
        allow_download: number;
      }>(
        "SELECT is_enabled, allow_download FROM trip_photo_shares WHERE trip_id = ? AND share_token = ?",
        [photo.tripId, shareToken]
      );
      if (
        share &&
        Boolean(Number(share.is_enabled || 0)) &&
        !photo.isHidden &&
        (!isDownload || Boolean(Number(share.allow_download || 0)))
      ) {
        authorized = true;
      }
    }
    if (!authorized) {
      const session = getVerifiedSessionFromRequest(request);
      if (session && (await isTripMemberD1(photo.tripId, session.uid))) {
        authorized = true;
      }
    }
    if (!authorized) {
      await logBlockedRequest(request, 403, `Forbidden drive-photo (${photoId})`);
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const tokenRec = await d1First<{
      encrypted_refresh_token: string;
      status: string;
    }>(
      "SELECT encrypted_refresh_token, status FROM user_drive_tokens WHERE user_id = ?",
      [photo.uploaderId]
    );
    if (tokenRec && tokenRec.status === "connected") {
      encryptedRefreshToken = tokenRec.encrypted_refresh_token;
    }
  } else {
    const store = readLocalPhotoStore();
    photo = store.photos.find((p) => p.id === photoId);
    if (!photo) {
      return NextResponse.json({ error: "Photo not found" }, { status: 404 });
    }

    if (shareToken) {
      const share = store.shares[photo.tripId];
      if (
        share &&
        share.isEnabled &&
        share.shareToken === shareToken &&
        !photo.isHidden &&
        (!isDownload || share.allowDownload)
      ) {
        authorized = true;
      }
    }
    if (!authorized) {
      const session = getVerifiedSessionFromRequest(request);
      if (session && isUserMemberOfTripDocker(photo.tripId, session.uid)) {
        authorized = true;
      }
    }
    if (!authorized) {
      await logBlockedRequest(request, 403, `Forbidden drive-photo (${photoId})`);
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const tokenRec = store.driveTokens[photo.uploaderId];
    if (tokenRec && tokenRec.status === "connected") {
      encryptedRefreshToken = tokenRec.encryptedRefreshToken;
    }
  }

  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";
  const encKey = process.env.TOKEN_ENCRYPTION_KEY || "";

  if (!clientId || !clientSecret || !encKey || !encryptedRefreshToken) {
    return NextResponse.json(
      { error: "DRIVE_FILE_UNAVAILABLE" },
      { status: 410 }
    );
  }

  try {
    const refreshToken = await decryptDriveToken(encryptedRefreshToken, encKey);
    const { accessToken } = await refreshGoogleAccessToken({
      refreshToken,
      clientId,
      clientSecret,
    });

    if (isDownload) {
      const mediaRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          photo.driveFileId
        )}?alt=media`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (!mediaRes.ok || !mediaRes.body) {
        return NextResponse.json(
          { error: "DRIVE_FILE_UNAVAILABLE" },
          { status: 410 }
        );
      }
      const safeName = encodeURIComponent(photo.fileName || "photo.jpg");
      return new NextResponse(mediaRes.body, {
        status: 200,
        headers: {
          "Content-Type": photo.mimeType || "application/octet-stream",
          "Content-Disposition": `attachment; filename*=UTF-8''${safeName}`,
          "Cache-Control": "private, max-age=300",
        },
      });
    }

    const metaRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        photo.driveFileId
      )}?fields=thumbnailLink,mimeType`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (!metaRes.ok) {
      return NextResponse.json(
        { error: "DRIVE_FILE_UNAVAILABLE" },
        { status: 410 }
      );
    }
    const meta = (await metaRes.json()) as {
      thumbnailLink?: string;
      mimeType?: string;
    };

    const widthParam = /^w\d{2,4}$/.test(size) ? size : "w800";
    let upstreamRes: Response | null = null;

    if (meta.thumbnailLink) {
      const sizedThumb = meta.thumbnailLink.replace(/=s\d+.*$/, `=${widthParam}`);
      const r = await fetch(sizedThumb);
      if (r.ok) upstreamRes = r;
    }

    if (!upstreamRes) {
      const fallback = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
          photo.driveFileId
        )}?alt=media`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (fallback.ok) upstreamRes = fallback;
    }

    if (!upstreamRes || !upstreamRes.body) {
      return NextResponse.json(
        { error: "DRIVE_FILE_UNAVAILABLE" },
        { status: 410 }
      );
    }

    return new NextResponse(upstreamRes.body, {
      status: 200,
      headers: {
        "Content-Type": upstreamRes.headers.get("content-type") || "image/jpeg",
        "Cache-Control": "public, max-age=21600",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "DRIVE_FILE_UNAVAILABLE" },
      { status: 410 }
    );
  }
}
