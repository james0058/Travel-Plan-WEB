import {
  d1Batch,
  d1First,
  d1Query,
  type D1Statement,
} from "@/lib/cloudflare/d1-client";
import { computeStatePushEvents } from "@/lib/push/push-events";
import { sendWebPushMessage } from "@/lib/push/web-push-crypto";
import type { SharedTripDatabase } from "@/lib/store/seed-demo";
import type { ActivityLog, PublicRecapPayload, TripPhoto } from "@/types/trip";

export const MAX_LOGS_PER_USER = 1000;

let accessSchemaEnsured = false;

export async function ensureAccessLogSchemaD1(): Promise<void> {
  if (accessSchemaEnsured) return;
  accessSchemaEnsured = true;
  const alterStmts = [
    "ALTER TABLE activity_logs ADD COLUMN ip_address TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE activity_logs ADD COLUMN request_url TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE activity_logs ADD COLUMN http_method TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE activity_logs ADD COLUMN status_code INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE activity_logs ADD COLUMN user_agent TEXT NOT NULL DEFAULT ''",
  ];
  for (const sql of alterStmts) {
    await d1Query(sql).catch(() => {});
  }
  await d1Query(
    `CREATE TABLE IF NOT EXISTS user_access_traces (
      actor_key TEXT PRIMARY KEY,
      actor_email TEXT NOT NULL DEFAULT '',
      actor_name TEXT NOT NULL DEFAULT '',
      last_ip TEXT NOT NULL DEFAULT '',
      last_url TEXT NOT NULL DEFAULT '',
      last_method TEXT NOT NULL DEFAULT '',
      last_status INTEGER NOT NULL DEFAULT 0,
      last_user_agent TEXT NOT NULL DEFAULT '',
      hit_count INTEGER NOT NULL DEFAULT 1,
      alert_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    )`
  ).catch(() => {});
}

export function mapD1PhotoRow(r: Record<string, unknown>): TripPhoto {
  return {
    id: String(r.id || ""),
    tripId: String(r.trip_id || ""),
    placeId: r.place_id ? String(r.place_id) : null,
    uploaderId: String(r.uploader_id || ""),
    uploaderName: r.uploader_name ? String(r.uploader_name) : "",
    uploaderAvatarUrl: r.uploader_avatar_url ? String(r.uploader_avatar_url) : "",
    driveFileId: String(r.drive_file_id || ""),
    driveFolderId: r.drive_folder_id ? String(r.drive_folder_id) : "",
    fileName: String(r.file_name || "photo.jpg"),
    mimeType: String(r.mime_type || "image/jpeg"),
    sizeBytes: Number(r.size_bytes || 0),
    width: r.width != null ? Number(r.width) : undefined,
    height: r.height != null ? Number(r.height) : undefined,
    takenAt: r.taken_at ? String(r.taken_at) : null,
    exifLat: r.exif_lat != null ? Number(r.exif_lat) : null,
    exifLng: r.exif_lng != null ? Number(r.exif_lng) : null,
    cameraModel: r.camera_model ? String(r.camera_model) : "",
    matchSource: (r.match_source as TripPhoto["matchSource"]) || "unassigned",
    burstGroupId: r.burst_group_id ? String(r.burst_group_id) : null,
    voterIds: JSON.parse(String(r.voter_ids_json || "[]")),
    taggedUserIds: JSON.parse(String(r.tagged_user_ids_json || "[]")),
    isHidden: Boolean(Number(r.is_hidden || 0)),
    caption: r.caption ? String(r.caption) : "",
    createdAt: String(r.created_at || ""),
  };
}

export async function isTripMemberD1(
  tripId: string,
  userId: string
): Promise<boolean> {
  if (!tripId || !userId) return false;
  const ownerRow = await d1First(
    "SELECT id FROM trips WHERE id = ? AND owner_id = ?",
    [tripId, userId]
  );
  if (ownerRow) return true;
  const memRow = await d1First(
    "SELECT id FROM trip_members WHERE trip_id = ? AND user_id = ?",
    [tripId, userId]
  );
  return Boolean(memRow);
}

export async function isTripOwnerD1(
  tripId: string,
  userId: string
): Promise<boolean> {
  if (!tripId || !userId) return false;
  const ownerRow = await d1First(
    "SELECT id FROM trips WHERE id = ? AND owner_id = ?",
    [tripId, userId]
  );
  if (ownerRow) return true;
  const memRow = await d1First(
    "SELECT id FROM trip_members WHERE trip_id = ? AND user_id = ? AND role = 'owner'",
    [tripId, userId]
  );
  return Boolean(memRow);
}

export async function upsertActivityLogsAndTrimD1(
  logs: Array<{
    id?: string;
    action?: string;
    actorEmail?: string;
    actor_email?: string;
    actorName?: string;
    actor_name?: string;
    detail?: string;
    createdAt?: string;
    created_at?: string;
    ip?: string;
    ip_address?: string;
    url?: string;
    request_url?: string;
    method?: string;
    http_method?: string;
    statusCode?: number;
    status_code?: number;
    userAgent?: string;
    user_agent?: string;
  }>
): Promise<number> {
  if (!Array.isArray(logs) || logs.length === 0) return 0;
  await ensureAccessLogSchemaD1();
  const normalized = logs
    .map((raw) => {
      if (!raw || typeof raw !== "object") return null;
      const id = String(raw.id || "").trim();
      const actorEmail = String(raw.actorEmail || raw.actor_email || "")
        .trim()
        .toLowerCase();
      if (!id || !actorEmail) return null;
      const scRaw = Number(raw.statusCode ?? raw.status_code ?? 0);
      return {
        id,
        action: String(raw.action || "login"),
        actorEmail,
        actorName: String(raw.actorName || raw.actor_name || actorEmail),
        detail: String(raw.detail || ""),
        createdAt: String(
          raw.createdAt || raw.created_at || new Date().toISOString()
        ),
        ip: String(raw.ip || raw.ip_address || "").trim(),
        url: String(raw.url || raw.request_url || "").trim(),
        method: String(raw.method || raw.http_method || "").trim().toUpperCase(),
        statusCode: Number.isFinite(scRaw) && scRaw > 0 ? scRaw : 0,
        userAgent: String(raw.userAgent || raw.user_agent || "").trim(),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  if (normalized.length === 0) return 0;

  const touchedEmails = new Set<string>();
  const insertStmts: D1Statement[] = [];
  for (const log of normalized) {
    touchedEmails.add(log.actorEmail);
    insertStmts.push({
      sql: "INSERT OR IGNORE INTO activity_logs (id, action, actor_email, actor_name, detail, created_at, ip_address, request_url, http_method, status_code, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      params: [
        log.id,
        log.action,
        log.actorEmail,
        log.actorName,
        log.detail,
        log.createdAt,
        log.ip,
        log.url,
        log.method,
        log.statusCode,
        log.userAgent,
      ],
    });
  }
  await d1Batch(insertStmts);

  const trimStmts: D1Statement[] = Array.from(touchedEmails).map((email) => ({
    sql: `DELETE FROM activity_logs
          WHERE LOWER(actor_email) = ?
            AND id NOT IN (
              SELECT id FROM activity_logs
              WHERE LOWER(actor_email) = ?
              ORDER BY created_at DESC
              LIMIT ?
            )`,
    params: [email, email, MAX_LOGS_PER_USER],
  }));
  if (trimStmts.length > 0) {
    await d1Batch(trimStmts);
  }
  return normalized.length;
}

export async function getActivityLogCountsD1(): Promise<{
  userCounts: Record<string, number>;
  totalCount: number;
}> {
  const countsRes = await d1Query<{ email: string; cnt: number }>(
    "SELECT LOWER(actor_email) AS email, COUNT(*) AS cnt FROM activity_logs GROUP BY LOWER(actor_email)"
  );
  const userCounts: Record<string, number> = {};
  let totalCount = 0;
  for (const r of countsRes.results || []) {
    const email = String(r.email || "").trim().toLowerCase();
    const cnt = Number(r.cnt || 0);
    if (email) userCounts[email] = cnt;
    totalCount += cnt;
  }
  return { userCounts, totalCount };
}

export async function mirrorStateTablesToD1(
  state: Partial<SharedTripDatabase> & {
    activityLogs?: Array<Partial<ActivityLog>>;
  }
): Promise<void> {
  const stmts: D1Statement[] = [];
  const seenUsers = new Map<string, Record<string, unknown>>();
  const nowIso = new Date().toISOString();

  if (Array.isArray(state.members)) {
    for (const m of state.members) {
      if (m?.profile?.id) {
        seenUsers.set(m.profile.id, {
          ...m.profile,
          role:
            m.profile.email?.toLowerCase() === "kingofgun0058@gmail.com"
              ? "admin"
              : "user",
          status: "active",
          firstSeenAt: m.joinedAt || nowIso,
          lastLoginAt: m.joinedAt || nowIso,
          loginCount: 1,
        });
      }
    }
  }
  if (Array.isArray(state.requests)) {
    for (const r of state.requests) {
      if (r?.profile?.id && !seenUsers.has(r.profile.id)) {
        seenUsers.set(r.profile.id, {
          ...r.profile,
          role:
            r.profile.email?.toLowerCase() === "kingofgun0058@gmail.com"
              ? "admin"
              : "user",
          status: "active",
          firstSeenAt: r.createdAt || nowIso,
          lastLoginAt: r.createdAt || nowIso,
          loginCount: 1,
        });
      }
    }
  }
  if (Array.isArray(state.users)) {
    for (const u of state.users) {
      if (u?.id) {
        seenUsers.set(u.id, u as unknown as Record<string, unknown>);
      }
    }
  }

  for (const u of seenUsers.values()) {
    const email = String(u.email || "");
    const role = String(
      u.role ||
        (email.toLowerCase() === "kingofgun0058@gmail.com" ? "admin" : "user")
    );
    stmts.push({
      sql: "INSERT OR REPLACE INTO users (id, email, display_name, avatar_url, role, status, first_seen_at, last_login_at, login_count, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      params: [
        String(u.id || ""),
        email,
        String(u.displayName || ""),
        String(u.avatarUrl || ""),
        role,
        String(u.status || "active"),
        String(u.firstSeenAt || nowIso),
        String(u.lastLoginAt || nowIso),
        Number(u.loginCount || 1),
        nowIso,
      ],
    });
  }

  if (Array.isArray(state.trips)) {
    stmts.push({ sql: "DELETE FROM trips" });
    for (const t of state.trips) {
      stmts.push({
        sql: "INSERT INTO trips (id, title, description, start_date, end_date, cover_gif_url, invite_code, owner_id, currency, countries_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        params: [
          String(t.id || ""),
          String(t.title || ""),
          String(t.description || ""),
          String(t.startDate || ""),
          String(t.endDate || ""),
          t.coverGifUrl ? String(t.coverGifUrl) : null,
          String(t.inviteCode || ""),
          String(t.ownerId || ""),
          String(t.currency || "THB"),
          JSON.stringify(t.countries || ["TH"]),
          String(t.createdAt || nowIso),
        ],
      });
    }
  }

  if (Array.isArray(state.members)) {
    stmts.push({ sql: "DELETE FROM trip_members" });
    for (const m of state.members) {
      stmts.push({
        sql: "INSERT INTO trip_members (id, trip_id, user_id, role, joined_at) VALUES (?, ?, ?, ?, ?)",
        params: [
          String(m.id || ""),
          String(m.tripId || ""),
          String(m.userId || ""),
          String(m.role || "member"),
          String(m.joinedAt || nowIso),
        ],
      });
    }
  }

  if (Array.isArray(state.requests)) {
    stmts.push({ sql: "DELETE FROM trip_requests" });
    for (const r of state.requests) {
      stmts.push({
        sql: "INSERT INTO trip_requests (id, trip_id, user_id, status, message, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        params: [
          String(r.id || ""),
          String(r.tripId || ""),
          String(r.userId || ""),
          String(r.status || "pending"),
          String(r.message || ""),
          String(r.createdAt || nowIso),
        ],
      });
    }
  }

  if (Array.isArray(state.invites)) {
    stmts.push({ sql: "DELETE FROM trip_invites" });
    for (const inv of state.invites) {
      stmts.push({
        sql: "INSERT INTO trip_invites (id, trip_id, invited_email, invited_by, status, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        params: [
          String(inv.id || ""),
          String(inv.tripId || ""),
          String(inv.invitedEmail || ""),
          String(inv.invitedBy || ""),
          String(inv.status || "pending"),
          String(inv.createdAt || nowIso),
        ],
      });
    }
  }

  if (Array.isArray(state.places)) {
    stmts.push({ sql: "DELETE FROM places" });
    for (const p of state.places) {
      stmts.push({
        sql: `INSERT INTO places (
          id, trip_id, name, category, maps_url, lat, lng,
          country_code, country_name, province_id, province_name,
          district_id, district_name, day_number, start_time, end_time,
          description, icon_url, custom_emoji, added_by_id, voter_ids_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [
          String(p.id || ""),
          String(p.tripId || ""),
          String(p.name || ""),
          String(p.category || "cafe"),
          String(p.mapsUrl || ""),
          Number(p.lat || 0),
          Number(p.lng || 0),
          String(p.countryCode || "TH"),
          String(p.countryName || "Thailand"),
          String(p.provinceId || ""),
          String(p.provinceName || ""),
          p.districtId ? String(p.districtId) : null,
          p.districtName ? String(p.districtName) : null,
          p.dayNumber !== null && p.dayNumber !== undefined
            ? Number(p.dayNumber)
            : null,
          p.startTime ? String(p.startTime) : null,
          p.endTime ? String(p.endTime) : null,
          String(p.description || ""),
          p.iconUrl ? String(p.iconUrl) : null,
          p.customEmoji ? String(p.customEmoji) : null,
          String(p.addedBy?.id || ""),
          JSON.stringify(Array.isArray(p.voterIds) ? p.voterIds : []),
          String(p.createdAt || nowIso),
        ],
      });
    }
  }

  if (Array.isArray(state.expenses)) {
    stmts.push({ sql: "DELETE FROM trip_expenses" });
    for (const ex of state.expenses) {
      stmts.push({
        sql: `INSERT INTO trip_expenses (
          id, trip_id, title, amount, currency, paid_by,
          split_among_json, split_mode, split_amounts_json, settled_by_json,
          prompt_pay, bank_code, bank_account_number, bank_account_name, qr_code_url, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [
          String(ex.id || ""),
          String(ex.tripId || ""),
          String(ex.title || ""),
          Number(ex.amount || 0),
          String(ex.currency || "THB"),
          String(ex.paidBy || ""),
          JSON.stringify(Array.isArray(ex.splitAmong) ? ex.splitAmong : []),
          String(ex.splitMode || "equal"),
          JSON.stringify(ex.splitAmounts || {}),
          JSON.stringify(Array.isArray(ex.settledBy) ? ex.settledBy : []),
          ex.promptPay ? String(ex.promptPay) : null,
          ex.bankCode ? String(ex.bankCode) : null,
          ex.bankAccountNumber ? String(ex.bankAccountNumber) : null,
          ex.bankAccountName ? String(ex.bankAccountName) : null,
          ex.qrCodeUrl ? String(ex.qrCodeUrl) : null,
          String(ex.createdAt || nowIso),
        ],
      });
    }
  }

  if (Array.isArray(state.packingItems)) {
    stmts.push({ sql: "DELETE FROM packing_items" });
    for (const pk of state.packingItems) {
      stmts.push({
        sql: "INSERT INTO packing_items (id, trip_id, title, category, is_checked, assigned_to, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
        params: [
          String(pk.id || ""),
          String(pk.tripId || ""),
          String(pk.title || ""),
          String(pk.category || "shared"),
          pk.isChecked ? 1 : 0,
          pk.assignedTo ? String(pk.assignedTo) : null,
          String(pk.createdBy || ""),
        ],
      });
    }
  }

  if (stmts.length > 0) {
    await d1Batch(stmts);
  }
  await upsertActivityLogsAndTrimD1(state.activityLogs || []);
}

export async function dispatchPushForStateDiffD1(
  prevState: Partial<SharedTripDatabase> | null | undefined,
  nextState: Partial<SharedTripDatabase> | null | undefined
): Promise<void> {
  const pubKey = (process.env.VAPID_PUBLIC_KEY || "").trim();
  const privJwk = (process.env.VAPID_PRIVATE_JWK || "").trim();
  if (!pubKey || !privJwk) return;

  const jobs = computeStatePushEvents(prevState, nextState);
  if (jobs.length === 0) return;

  const subsRes = await d1Query<{
    endpoint: string;
    p256dh: string;
    auth: string;
    user_id: string;
    user_email: string;
  }>("SELECT endpoint, p256dh, auth, user_id, user_email FROM push_subscriptions");
  const subs = subsRes.results || [];
  if (subs.length === 0) return;

  const goneEndpoints = new Set<string>();
  for (const job of jobs) {
    const idSet = new Set(job.targetUserIds);
    const emailSet = new Set(job.targetEmails.map((e) => e.toLowerCase()));
    const matched = subs.filter(
      (s) =>
        idSet.has(s.user_id) ||
        (s.user_email && emailSet.has(s.user_email.toLowerCase()))
    );
    for (const target of matched) {
      try {
        const res = await sendWebPushMessage(
          {
            endpoint: target.endpoint,
            p256dh: target.p256dh,
            auth: target.auth,
          },
          {
            title: job.title,
            body: job.body,
            tag: job.tag,
            url: job.url,
          },
          pubKey,
          privJwk
        );
        if (res.gone) goneEndpoints.add(target.endpoint);
      } catch {
        // Ignore single delivery failure
      }
    }
  }
  if (goneEndpoints.size > 0) {
    await d1Batch(
      Array.from(goneEndpoints).map((ep) => ({
        sql: "DELETE FROM push_subscriptions WHERE endpoint = ?",
        params: [ep],
      }))
    );
  }
}

export async function buildPublicRecapD1(
  token: string
): Promise<PublicRecapPayload | null> {
  const share = await d1First<{
    trip_id: string;
    allow_download: number;
  }>(
    "SELECT trip_id, allow_download FROM trip_photo_shares WHERE share_token = ? AND is_enabled = 1",
    [token]
  );
  if (!share) return null;

  const tripRow = await d1First<Record<string, unknown>>(
    "SELECT id, title, description, start_date, end_date, cover_gif_url, countries_json FROM trips WHERE id = ?",
    [share.trip_id]
  );
  if (!tripRow) return null;

  const [placesRes, photosRes] = await Promise.all([
    d1Query<Record<string, unknown>>(
      "SELECT id, name, category, lat, lng, country_code, country_name, province_id, province_name, district_id, district_name, day_number, start_time, end_time, icon_url, custom_emoji FROM places WHERE trip_id = ?",
      [share.trip_id]
    ),
    d1Query<Record<string, unknown>>(
      "SELECT id, place_id, file_name, width, height, taken_at, caption, voter_ids_json FROM trip_photos WHERE trip_id = ? AND is_hidden = 0 ORDER BY COALESCE(taken_at, created_at) ASC",
      [share.trip_id]
    ),
  ]);

  return {
    trip: {
      id: String(tripRow.id),
      title: String(tripRow.title),
      description: String(tripRow.description || ""),
      startDate: String(tripRow.start_date),
      endDate: String(tripRow.end_date),
      coverGifUrl: tripRow.cover_gif_url
        ? String(tripRow.cover_gif_url)
        : undefined,
      countries: JSON.parse(String(tripRow.countries_json || '["TH"]')),
    },
    places: (placesRes.results || []).map((p) => ({
      id: String(p.id),
      name: String(p.name),
      category: String(p.category) as PublicRecapPayload["places"][number]["category"],
      lat: Number(p.lat),
      lng: Number(p.lng),
      countryCode: String(p.country_code),
      countryName: String(p.country_name),
      provinceId: String(p.province_id),
      provinceName: String(p.province_name),
      districtId: p.district_id ? String(p.district_id) : undefined,
      districtName: p.district_name ? String(p.district_name) : undefined,
      dayNumber: p.day_number != null ? Number(p.day_number) : null,
      startTime: p.start_time ? String(p.start_time) : undefined,
      endTime: p.end_time ? String(p.end_time) : undefined,
      iconUrl: p.icon_url ? String(p.icon_url) : undefined,
      customEmoji: p.custom_emoji ? String(p.custom_emoji) : undefined,
    })),
    photos: (photosRes.results || []).map((ph) => ({
      id: String(ph.id),
      placeId: ph.place_id ? String(ph.place_id) : null,
      fileName: String(ph.file_name),
      width: ph.width != null ? Number(ph.width) : undefined,
      height: ph.height != null ? Number(ph.height) : undefined,
      takenAt: ph.taken_at ? String(ph.taken_at) : null,
      caption: ph.caption ? String(ph.caption) : undefined,
      voterCount: JSON.parse(String(ph.voter_ids_json || "[]")).length,
    })),
    allowDownload: Boolean(Number(share.allow_download || 0)),
  };
}
