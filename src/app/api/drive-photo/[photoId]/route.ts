import { NextResponse, connection } from "next/server";
import {
  decryptDriveToken,
  refreshGoogleAccessToken,
} from "@/lib/drive/drive-crypto";
import {
  isUserMemberOfTripDocker,
  readLocalPhotoStore,
} from "@/lib/drive/docker-drive-store";

export async function GET(
  request: Request,
  context: { params: Promise<{ photoId: string }> }
) {
  await connection();
  const { photoId } = await context.params;
  const { searchParams } = new URL(request.url);
  const userId = String(searchParams.get("userId") || "").trim();
  const shareToken = String(searchParams.get("shareToken") || "").trim();
  const size = String(searchParams.get("size") || "w800").trim();
  const isDownload = searchParams.get("download") === "1";

  const store = readLocalPhotoStore();
  const photo = store.photos.find((p) => p.id === photoId);
  if (!photo) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }

  let authorized = false;
  if (userId && isUserMemberOfTripDocker(photo.tripId, userId)) {
    authorized = true;
  } else if (shareToken) {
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
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";
  const encKey = process.env.TOKEN_ENCRYPTION_KEY || "";
  const tokenRec = store.driveTokens[photo.uploaderId];

  if (!clientId || !clientSecret || !encKey || !tokenRec || tokenRec.status !== "connected") {
    return NextResponse.json(
      { error: "DRIVE_FILE_UNAVAILABLE" },
      { status: 410 }
    );
  }

  try {
    const refreshToken = await decryptDriveToken(
      tokenRec.encryptedRefreshToken,
      encKey
    );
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
          "Access-Control-Allow-Origin": "*",
        },
      });
    }

    // Fetch thumbnailLink (high-res Google Drive preview without downloading full RAW/original)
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
        "Content-Type":
          upstreamRes.headers.get("content-type") || "image/jpeg",
        "Cache-Control": "public, max-age=21600",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "DRIVE_FILE_UNAVAILABLE" },
      { status: 410 }
    );
  }
}
