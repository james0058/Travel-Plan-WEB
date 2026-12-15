import { NextResponse } from "next/server";
import crypto from "crypto";
import { getVerifiedSessionFromRequest } from "@/lib/auth/session";
import { d1First, d1Query, isD1Configured } from "@/lib/cloudflare/d1-client";
import { isTripOwnerD1 } from "@/lib/cloudflare/d1-sync";
import {
  isUserTripOwnerDocker,
  readLocalPhotoStore,
  writeLocalPhotoStore,
} from "@/lib/drive/docker-drive-store";
import {
  logBlockedRequest,
  recordRequestTrace,
} from "@/lib/security/access-logger";
import type { TripPhotoShare } from "@/types/trip";

export async function POST(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    await logBlockedRequest(request, 401, "Unauthenticated photo share");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = (await request.json()) as {
      tripId?: string;
      isEnabled?: boolean;
      allowDownload?: boolean;
      regenerate?: boolean;
    };
    const tripId = String(body.tripId || "").trim();
    const userId = session.uid;

    if (!tripId) {
      return NextResponse.json({ error: "Missing tripId" }, { status: 400 });
    }

    const isOwner = isD1Configured()
      ? await isTripOwnerD1(tripId, userId)
      : isUserTripOwnerDocker(tripId, userId);
    if (!isOwner) {
      await logBlockedRequest(request, 403, `Non-owner share change (${tripId})`, session);
      return NextResponse.json(
        { error: "เฉพาะหัวหน้าทริปเท่านั้นที่จัดการลิงก์แชร์ได้" },
        { status: 403 }
      );
    }
    void recordRequestTrace({
      request,
      session,
      action: "api_access",
      statusCode: 200,
      writeActivityRow: false,
      traceMinIntervalMs: 30_000,
    });

    if (isD1Configured()) {
      const existing = await d1First<{
        share_token: string;
        is_enabled: number;
        allow_download: number;
      }>(
        "SELECT share_token, is_enabled, allow_download FROM trip_photo_shares WHERE trip_id = ?",
        [tripId]
      );
      const shareToken =
        !existing?.share_token || body.regenerate
          ? crypto.randomBytes(16).toString("hex")
          : existing.share_token;
      const isEnabled =
        typeof body.isEnabled === "boolean"
          ? body.isEnabled
          : existing
          ? Boolean(Number(existing.is_enabled || 0))
          : true;
      const allowDownload =
        typeof body.allowDownload === "boolean"
          ? body.allowDownload
          : existing
          ? Boolean(Number(existing.allow_download || 0))
          : false;
      const updatedAt = new Date().toISOString();
      await d1Query(
        "INSERT OR REPLACE INTO trip_photo_shares (trip_id, share_token, is_enabled, allow_download, created_by, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
        [
          tripId,
          shareToken,
          isEnabled ? 1 : 0,
          allowDownload ? 1 : 0,
          userId,
          updatedAt,
        ]
      );
      return NextResponse.json({
        ok: true,
        share: { tripId, shareToken, isEnabled, allowDownload, updatedAt },
      });
    }

    const store = readLocalPhotoStore();
    const existing = store.shares[tripId];
    const shareToken =
      !existing || body.regenerate
        ? crypto.randomBytes(16).toString("hex")
        : existing.shareToken;

    const nextShare: TripPhotoShare = {
      tripId,
      shareToken,
      isEnabled:
        typeof body.isEnabled === "boolean"
          ? body.isEnabled
          : existing?.isEnabled ?? true,
      allowDownload:
        typeof body.allowDownload === "boolean"
          ? body.allowDownload
          : existing?.allowDownload ?? false,
      updatedAt: new Date().toISOString(),
    };

    store.shares[tripId] = nextShare;
    writeLocalPhotoStore(store);
    return NextResponse.json({ ok: true, share: nextShare });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
