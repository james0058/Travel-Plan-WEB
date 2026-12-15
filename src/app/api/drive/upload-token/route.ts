import { NextResponse } from "next/server";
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

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      userId?: string;
      tripId?: string;
      tripTitle?: string;
    };
    const userId = String(body.userId || "").trim();
    const tripId = String(body.tripId || "").trim();
    const tripTitle = String(body.tripTitle || "Trip").trim();

    if (!userId || !tripId) {
      return NextResponse.json(
        { error: "Missing userId or tripId" },
        { status: 400 }
      );
    }
    if (!isUserMemberOfTripDocker(tripId, userId)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";
    const encKey = process.env.TOKEN_ENCRYPTION_KEY || "";
    if (!clientId || !clientSecret || !encKey) {
      return NextResponse.json(
        { error: "Drive secret not configured" },
        { status: 503 }
      );
    }

    const store = readLocalPhotoStore();
    const rec = store.driveTokens[userId];
    if (!rec || rec.status !== "connected") {
      return NextResponse.json(
        { error: "DRIVE_NOT_CONNECTED" },
        { status: 401 }
      );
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
