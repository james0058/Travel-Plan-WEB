import { NextResponse, connection } from "next/server";
import { getVerifiedSessionFromRequest } from "@/lib/auth/session";
import {
  d1Batch,
  d1First,
  d1Query,
  isD1Configured,
  type D1Statement,
} from "@/lib/cloudflare/d1-client";
import {
  isTripMemberD1,
  isTripOwnerD1,
  mapD1PhotoRow,
} from "@/lib/cloudflare/d1-sync";
import {
  isUserMemberOfTripDocker,
  isUserTripOwnerDocker,
  readLocalPhotoStore,
  writeLocalPhotoStore,
} from "@/lib/drive/docker-drive-store";
import {
  logBlockedRequest,
  recordRequestTrace,
} from "@/lib/security/access-logger";
import type { PhotoMatchSource, TripPhoto } from "@/types/trip";

export async function GET(request: Request) {
  await connection();
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    await logBlockedRequest(request, 401, "Unauthenticated photos read");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const tripId = String(searchParams.get("tripId") || "").trim();
  const userId = session.uid;

  if (!tripId) {
    return NextResponse.json({ error: "Missing tripId" }, { status: 400 });
  }

  if (isD1Configured()) {
    if (!(await isTripMemberD1(tripId, userId))) {
      await logBlockedRequest(request, 403, `Non-member photos read (${tripId})`, session);
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    void recordRequestTrace({
      request,
      session,
      action: "api_access",
      statusCode: 200,
      writeActivityRow: false,
      traceMinIntervalMs: 60_000,
    });
    const [rows, shareRow] = await Promise.all([
      d1Query<Record<string, unknown>>(
        "SELECT * FROM trip_photos WHERE trip_id = ? ORDER BY COALESCE(taken_at, created_at) ASC",
        [tripId]
      ),
      d1First<Record<string, unknown>>(
        "SELECT trip_id, share_token, is_enabled, allow_download, updated_at FROM trip_photo_shares WHERE trip_id = ?",
        [tripId]
      ),
    ]);
    return NextResponse.json({
      photos: (rows.results || []).map(mapD1PhotoRow),
      share: shareRow
        ? {
            tripId: String(shareRow.trip_id),
            shareToken: String(shareRow.share_token),
            isEnabled: Boolean(Number(shareRow.is_enabled || 0)),
            allowDownload: Boolean(Number(shareRow.allow_download || 0)),
            updatedAt: String(shareRow.updated_at || ""),
          }
        : null,
    });
  }

  if (!isUserMemberOfTripDocker(tripId, userId)) {
    await logBlockedRequest(request, 403, `Non-member photos read (${tripId})`, session);
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  void recordRequestTrace({
    request,
    session,
    action: "api_access",
    statusCode: 200,
    writeActivityRow: false,
    traceMinIntervalMs: 60_000,
  });

  const store = readLocalPhotoStore();
  const photos = store.photos.filter((p) => p.tripId === tripId);
  const share = store.shares[tripId] || null;
  return NextResponse.json({ photos, share });
}

export async function POST(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    await logBlockedRequest(request, 401, "Unauthenticated photos create");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = (await request.json()) as {
      tripId?: string;
      items?: Array<Partial<TripPhoto>>;
    };
    const tripId = String(body.tripId || "").trim();
    const userId = session.uid;
    const items = Array.isArray(body.items) ? body.items : [];

    if (!tripId || items.length === 0) {
      return NextResponse.json(
        { error: "Missing tripId or items" },
        { status: 400 }
      );
    }

    const isMember = isD1Configured()
      ? await isTripMemberD1(tripId, userId)
      : isUserMemberOfTripDocker(tripId, userId);
    if (!isMember) {
      await logBlockedRequest(request, 403, `Non-member photos create (${tripId})`, session);
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    void recordRequestTrace({
      request,
      session,
      action: "api_access",
      statusCode: 200,
      writeActivityRow: false,
    });

    const nowIso = new Date().toISOString();
    const created: TripPhoto[] = [];

    for (const raw of items) {
      if (!raw.driveFileId) continue;
      created.push({
        id:
          raw.id ||
          `photo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        tripId,
        placeId: raw.placeId || null,
        uploaderId: userId,
        uploaderName: raw.uploaderName || session.name || "",
        uploaderAvatarUrl: raw.uploaderAvatarUrl || "",
        driveFileId: String(raw.driveFileId),
        driveFolderId: String(raw.driveFolderId || ""),
        fileName: String(raw.fileName || "photo.jpg"),
        mimeType: String(raw.mimeType || "image/jpeg"),
        sizeBytes: Number(raw.sizeBytes || 0),
        width: raw.width ? Number(raw.width) : undefined,
        height: raw.height ? Number(raw.height) : undefined,
        takenAt: raw.takenAt || null,
        exifLat: typeof raw.exifLat === "number" ? raw.exifLat : null,
        exifLng: typeof raw.exifLng === "number" ? raw.exifLng : null,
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
      });
    }

    if (isD1Configured()) {
      const stmts: D1Statement[] = created.map((p) => ({
        sql: `INSERT INTO trip_photos (
          id, trip_id, place_id, uploader_id, uploader_name, uploader_avatar_url,
          drive_file_id, drive_folder_id, file_name, mime_type, size_bytes,
          width, height, taken_at, exif_lat, exif_lng, camera_model,
          match_source, burst_group_id, voter_ids_json, tagged_user_ids_json,
          is_hidden, caption, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [
          p.id,
          p.tripId,
          p.placeId,
          p.uploaderId,
          p.uploaderName || "",
          p.uploaderAvatarUrl || "",
          p.driveFileId,
          p.driveFolderId,
          p.fileName,
          p.mimeType,
          p.sizeBytes,
          p.width ?? null,
          p.height ?? null,
          p.takenAt ?? null,
          p.exifLat ?? null,
          p.exifLng ?? null,
          p.cameraModel || "",
          p.matchSource,
          p.burstGroupId ?? null,
          JSON.stringify(p.voterIds),
          JSON.stringify(p.taggedUserIds),
          p.isHidden ? 1 : 0,
          p.caption || "",
          p.createdAt,
        ],
      }));
      if (stmts.length > 0) await d1Batch(stmts);
      return NextResponse.json({ ok: true, photos: created });
    }

    const store = readLocalPhotoStore();
    store.photos.push(...created);
    writeLocalPhotoStore(store);
    return NextResponse.json({ ok: true, photos: created });
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    await logBlockedRequest(request, 401, "Unauthenticated photo update");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = (await request.json()) as {
      photoId?: string;
      action?: "vote" | "hide" | "tag" | "assign_place" | "caption";
      placeId?: string | null;
      taggedUserIds?: string[];
      targetUserId?: string;
      caption?: string;
      isHidden?: boolean;
    };
    const photoId = String(body.photoId || "").trim();
    const userId = session.uid;
    if (!photoId) {
      return NextResponse.json({ error: "Missing photoId" }, { status: 400 });
    }

    if (isD1Configured()) {
      const row = await d1First<Record<string, unknown>>(
        "SELECT * FROM trip_photos WHERE id = ?",
        [photoId]
      );
      if (!row) {
        return NextResponse.json({ error: "Photo not found" }, { status: 404 });
      }
      if (!(await isTripMemberD1(String(row.trip_id), userId))) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const next = mapD1PhotoRow(row);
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
      await d1Query(
        "UPDATE trip_photos SET place_id = ?, match_source = ?, voter_ids_json = ?, tagged_user_ids_json = ?, is_hidden = ?, caption = ? WHERE id = ?",
        [
          next.placeId,
          next.matchSource,
          JSON.stringify(next.voterIds),
          JSON.stringify(next.taggedUserIds),
          next.isHidden ? 1 : 0,
          next.caption || "",
          photoId,
        ]
      );
      return NextResponse.json({ ok: true, photo: next });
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
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    await logBlockedRequest(request, 401, "Unauthenticated photo delete");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const photoId = String(searchParams.get("photoId") || "").trim();
  const userId = session.uid;
  if (!photoId) {
    return NextResponse.json({ error: "Missing photoId" }, { status: 400 });
  }

  if (isD1Configured()) {
    const row = await d1First<{ trip_id: string; uploader_id: string }>(
      "SELECT trip_id, uploader_id FROM trip_photos WHERE id = ?",
      [photoId]
    );
    if (!row) {
      return NextResponse.json({ error: "Photo not found" }, { status: 404 });
    }
    const canDelete =
      row.uploader_id === userId || (await isTripOwnerD1(row.trip_id, userId));
    if (!canDelete) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await d1Query("DELETE FROM trip_photos WHERE id = ?", [photoId]);
    return NextResponse.json({ ok: true });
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
