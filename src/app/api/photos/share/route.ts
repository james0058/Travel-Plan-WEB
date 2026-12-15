import { NextResponse } from "next/server";
import crypto from "crypto";
import {
  isUserTripOwnerDocker,
  readLocalPhotoStore,
  writeLocalPhotoStore,
} from "@/lib/drive/docker-drive-store";
import type { TripPhotoShare } from "@/types/trip";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      tripId?: string;
      userId?: string;
      isEnabled?: boolean;
      allowDownload?: boolean;
      regenerate?: boolean;
    };
    const tripId = String(body.tripId || "").trim();
    const userId = String(body.userId || "").trim();

    if (!tripId || !userId) {
      return NextResponse.json(
        { error: "Missing tripId or userId" },
        { status: 400 }
      );
    }
    if (!isUserTripOwnerDocker(tripId, userId)) {
      return NextResponse.json(
        { error: "เฉพาะหัวหน้าทริปเท่านั้นที่จัดการลิงก์แชร์ได้" },
        { status: 403 }
      );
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
