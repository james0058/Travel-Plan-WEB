import { NextResponse, connection } from "next/server";
import {
  isUserMemberOfTripDocker,
  isUserTripOwnerDocker,
  readLocalPhotoStore,
  writeLocalPhotoStore,
} from "@/lib/drive/docker-drive-store";
import type { PhotoMatchSource, TripPhoto } from "@/types/trip";

export async function GET(request: Request) {
  await connection();
  const { searchParams } = new URL(request.url);
  const tripId = String(searchParams.get("tripId") || "").trim();
  const userId = String(searchParams.get("userId") || "").trim();

  if (!tripId || !userId) {
    return NextResponse.json(
      { error: "Missing tripId or userId" },
      { status: 400 }
    );
  }
  if (!isUserMemberOfTripDocker(tripId, userId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const store = readLocalPhotoStore();
  const photos = store.photos.filter((p) => p.tripId === tripId);
  const share = store.shares[tripId] || null;
  return NextResponse.json({ photos, share });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      tripId?: string;
      userId?: string;
      items?: Array<Partial<TripPhoto>>;
    };
    const tripId = String(body.tripId || "").trim();
    const userId = String(body.userId || "").trim();
    const items = Array.isArray(body.items) ? body.items : [];

    if (!tripId || !userId || items.length === 0) {
      return NextResponse.json(
        { error: "Missing tripId, userId, or items" },
        { status: 400 }
      );
    }
    if (!isUserMemberOfTripDocker(tripId, userId)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const store = readLocalPhotoStore();
    const nowIso = new Date().toISOString();
    const created: TripPhoto[] = [];

    for (const raw of items) {
      if (!raw.driveFileId) continue;
      const photo: TripPhoto = {
        id:
          raw.id ||
          `photo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        tripId,
        placeId: raw.placeId || null,
        uploaderId: userId,
        uploaderName: raw.uploaderName || "",
        uploaderAvatarUrl: raw.uploaderAvatarUrl || "",
        driveFileId: String(raw.driveFileId),
        driveFolderId: String(raw.driveFolderId || ""),
        fileName: String(raw.fileName || "photo.jpg"),
        mimeType: String(raw.mimeType || "image/jpeg"),
        sizeBytes: Number(raw.sizeBytes || 0),
        width: raw.width ? Number(raw.width) : undefined,
        height: raw.height ? Number(raw.height) : undefined,
        takenAt: raw.takenAt || null,
        exifLat:
          typeof raw.exifLat === "number" ? raw.exifLat : null,
        exifLng:
          typeof raw.exifLng === "number" ? raw.exifLng : null,
        cameraModel: raw.cameraModel || "",
        matchSource: (raw.matchSource as PhotoMatchSource) || "unassigned",
        burstGroupId: raw.burstGroupId || null,
        voterIds: Array.isArray(raw.voterIds) ? raw.voterIds : [],
        taggedUserIds: Array.isArray(raw.taggedUserIds)
          ? raw.taggedUserIds
          : [],
        isHidden: Boolean(raw.isHidden),
        caption: raw.caption || "",
        createdAt: raw.createdAt || nowIso,
      };
      store.photos.push(photo);
      created.push(photo);
    }

    writeLocalPhotoStore(store);
    return NextResponse.json({ ok: true, photos: created });
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      photoId?: string;
      userId?: string;
      action?: "vote" | "hide" | "tag" | "assign_place" | "caption";
      placeId?: string | null;
      taggedUserIds?: string[];
      targetUserId?: string;
      caption?: string;
      isHidden?: boolean;
    };
    const photoId = String(body.photoId || "").trim();
    const userId = String(body.userId || "").trim();
    if (!photoId || !userId) {
      return NextResponse.json(
        { error: "Missing photoId or userId" },
        { status: 400 }
      );
    }

    const store = readLocalPhotoStore();
    const idx = store.photos.findIndex((p) => p.id === photoId);
    if (idx === -1) {
      return NextResponse.json({ error: "Photo not found" }, { status: 404 });
    }
    const photo = store.photos[idx];
    if (!isUserMemberOfTripDocker(photo.tripId, userId)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const next = { ...photo };
    if (body.action === "vote") {
      const exists = next.voterIds.includes(userId);
      next.voterIds = exists
        ? next.voterIds.filter((id) => id !== userId)
        : [...next.voterIds, userId];
    } else if (body.action === "hide") {
      next.isHidden =
        typeof body.isHidden === "boolean" ? body.isHidden : !next.isHidden;
    } else if (body.action === "tag") {
      if (Array.isArray(body.taggedUserIds)) {
        next.taggedUserIds = body.taggedUserIds;
      } else if (body.targetUserId) {
        const exists = next.taggedUserIds.includes(body.targetUserId);
        next.taggedUserIds = exists
          ? next.taggedUserIds.filter((id) => id !== body.targetUserId)
          : [...next.taggedUserIds, body.targetUserId];
      }
    } else if (body.action === "assign_place") {
      next.placeId = body.placeId || null;
      next.matchSource = body.placeId ? "manual" : "unassigned";
    } else if (body.action === "caption") {
      next.caption = String(body.caption || "").slice(0, 300);
    }

    store.photos[idx] = next;
    writeLocalPhotoStore(store);
    return NextResponse.json({ ok: true, photo: next });
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const photoId = String(searchParams.get("photoId") || "").trim();
  const userId = String(searchParams.get("userId") || "").trim();
  if (!photoId || !userId) {
    return NextResponse.json(
      { error: "Missing photoId or userId" },
      { status: 400 }
    );
  }

  const store = readLocalPhotoStore();
  const photo = store.photos.find((p) => p.id === photoId);
  if (!photo) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }
  const canDelete =
    photo.uploaderId === userId || isUserTripOwnerDocker(photo.tripId, userId);
  if (!canDelete) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  store.photos = store.photos.filter((p) => p.id !== photoId);
  writeLocalPhotoStore(store);
  return NextResponse.json({ ok: true });
}
