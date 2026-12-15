import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const dataDir = path.join(root, ".data");
const mediaDir = path.join(dataDir, "media");
const backupsRoot = path.join(dataDir, "backups");

function ensureDirs() {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(mediaDir, { recursive: true });
  fs.mkdirSync(backupsRoot, { recursive: true });
}

function timestampTag() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(
    d.getHours()
  )}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function backupLocalData() {
  ensureDirs();
  const snapDir = path.join(backupsRoot, `backup_${timestampTag()}`);
  fs.mkdirSync(snapDir, { recursive: true });
  for (const name of [
    "state.json",
    "activity-logs.json",
    "access-traces.json",
    "photos.json",
    "push-subscriptions.json",
  ]) {
    const src = path.join(dataDir, name);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(snapDir, name));
    }
  }
  const snapMedia = path.join(snapDir, "media");
  if (fs.existsSync(mediaDir)) {
    fs.mkdirSync(snapMedia, { recursive: true });
    for (const f of fs.readdirSync(mediaDir)) {
      const full = path.join(mediaDir, f);
      if (fs.statSync(full).isFile()) {
        fs.copyFileSync(full, path.join(snapMedia, f));
      }
    }
  }
  return snapDir;
}

function importFromSql(sqlFilePath) {
  const absPath = path.isAbsolute(sqlFilePath)
    ? sqlFilePath
    : path.join(root, sqlFilePath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`SQL file not found: ${absPath}`);
  }
  backupLocalData();

  const sql = fs.readFileSync(absPath, "utf8");
  const db = new DatabaseSync(":memory:");
  db.exec(sql);

  const stRow = db
    .prepare("SELECT revision, updated_at, state_json FROM app_state WHERE id = ?")
    .get("main");
  if (stRow) {
    fs.writeFileSync(
      path.join(dataDir, "state.json"),
      JSON.stringify({
        revision: Number(stRow.revision || 1),
        updatedAt: stRow.updated_at || new Date().toISOString(),
        state: JSON.parse(String(stRow.state_json)),
      }),
      "utf8"
    );
  }

  const logCols = new Set(
    db
      .prepare("PRAGMA table_info(activity_logs)")
      .all()
      .map((c) => String(c.name || ""))
  );
  const hasExtendedLogCols = logCols.has("ip_address");
  const logs = db
    .prepare(
      hasExtendedLogCols
        ? "SELECT id, action, actor_email AS actorEmail, actor_name AS actorName, detail, created_at AS createdAt, ip_address AS ip, request_url AS url, http_method AS method, status_code AS statusCode, user_agent AS userAgent FROM activity_logs ORDER BY created_at DESC"
        : "SELECT id, action, actor_email AS actorEmail, actor_name AS actorName, detail, created_at AS createdAt FROM activity_logs ORDER BY created_at DESC"
    )
    .all();
  fs.writeFileSync(
    path.join(dataDir, "activity-logs.json"),
    JSON.stringify(logs),
    "utf8"
  );

  const traceTable = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='user_access_traces'")
    .get();
  if (traceTable) {
    const tracesMap = {};
    for (const r of db.prepare("SELECT * FROM user_access_traces").all()) {
      tracesMap[String(r.actor_key)] = {
        actorKey: String(r.actor_key || ""),
        actorEmail: String(r.actor_email || ""),
        actorName: String(r.actor_name || ""),
        lastIp: String(r.last_ip || ""),
        lastUrl: String(r.last_url || ""),
        lastMethod: String(r.last_method || ""),
        lastStatus: Number(r.last_status || 0),
        lastUserAgent: String(r.last_user_agent || ""),
        hitCount: Number(r.hit_count || 1),
        alertCount: Number(r.alert_count || 0),
        updatedAt: String(r.updated_at || ""),
      };
    }
    fs.writeFileSync(
      path.join(dataDir, "access-traces.json"),
      JSON.stringify(tracesMap),
      "utf8"
    );
  }

  const mFiles = db.prepare("SELECT filename, mime_type FROM media_files").all();
  for (const mf of mFiles) {
    const chunks = db
      .prepare(
        "SELECT data_b64 FROM media_chunks WHERE filename = ? ORDER BY chunk_index ASC"
      )
      .all(mf.filename);
    const b64 = chunks.map((c) => c.data_b64).join("");
    fs.writeFileSync(
      path.join(mediaDir, path.basename(String(mf.filename))),
      Buffer.from(b64, "base64")
    );
  }

  const driveTokens = {};
  for (const dt of db.prepare("SELECT * FROM user_drive_tokens").all()) {
    driveTokens[String(dt.user_id)] = {
      userId: String(dt.user_id),
      googleEmail: String(dt.google_email || ""),
      encryptedRefreshToken: String(dt.encrypted_refresh_token),
      rootFolderId: String(dt.root_folder_id || ""),
      status: String(dt.status || "connected"),
      updatedAt: String(dt.updated_at || new Date().toISOString()),
    };
  }

  const photos = db
    .prepare(
      "SELECT * FROM trip_photos ORDER BY COALESCE(taken_at, created_at) ASC"
    )
    .all()
    .map((r) => ({
      id: r.id,
      tripId: r.trip_id,
      placeId: r.place_id || null,
      uploaderId: r.uploader_id,
      uploaderName: r.uploader_name || "",
      uploaderAvatarUrl: r.uploader_avatar_url || "",
      driveFileId: r.drive_file_id,
      driveFolderId: r.drive_folder_id || "",
      fileName: r.file_name,
      mimeType: r.mime_type || "image/jpeg",
      sizeBytes: Number(r.size_bytes || 0),
      width: r.width != null ? Number(r.width) : undefined,
      height: r.height != null ? Number(r.height) : undefined,
      takenAt: r.taken_at || null,
      exifLat: r.exif_lat != null ? Number(r.exif_lat) : null,
      exifLng: r.exif_lng != null ? Number(r.exif_lng) : null,
      cameraModel: r.camera_model || "",
      matchSource: r.match_source || "unassigned",
      burstGroupId: r.burst_group_id || null,
      voterIds: JSON.parse(String(r.voter_ids_json || "[]")),
      taggedUserIds: JSON.parse(String(r.tagged_user_ids_json || "[]")),
      isHidden: Boolean(Number(r.is_hidden || 0)),
      caption: r.caption || "",
      createdAt: r.created_at,
    }));

  const shares = {};
  for (const sh of db.prepare("SELECT * FROM trip_photo_shares").all()) {
    shares[String(sh.trip_id)] = {
      tripId: String(sh.trip_id),
      shareToken: String(sh.share_token),
      isEnabled: Boolean(Number(sh.is_enabled || 0)),
      allowDownload: Boolean(Number(sh.allow_download || 0)),
      updatedAt: String(sh.updated_at || ""),
    };
  }

  fs.writeFileSync(
    path.join(dataDir, "photos.json"),
    JSON.stringify({ driveTokens, photos, shares }),
    "utf8"
  );

  const pushSubs = db
    .prepare(
      "SELECT endpoint, p256dh, auth, user_id AS userId, user_email AS userEmail, platform, updated_at AS updatedAt FROM push_subscriptions"
    )
    .all();
  fs.writeFileSync(
    path.join(dataDir, "push-subscriptions.json"),
    JSON.stringify(pushSubs),
    "utf8"
  );

  console.log(
    JSON.stringify({
      ok: true,
      revision: stRow?.revision || 0,
      logsCount: logs.length,
      mediaCount: mFiles.length,
      driveTokensCount: Object.keys(driveTokens).length,
      photosCount: photos.length,
      sharesCount: Object.keys(shares).length,
      pushSubsCount: pushSubs.length,
    })
  );
}

function sqlLit(val) {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number") return Number.isFinite(val) ? String(val) : "NULL";
  if (typeof val === "boolean") return val ? "1" : "0";
  return `'${String(val).replace(/'/g, "''")}'`;
}

function detectMime(name) {
  const l = name.toLowerCase();
  if (l.endsWith(".webp")) return "image/webp";
  if (l.endsWith(".jpg") || l.endsWith(".jpeg")) return "image/jpeg";
  if (l.endsWith(".png")) return "image/png";
  if (l.endsWith(".gif")) return "image/gif";
  return "application/octet-stream";
}

function exportLocalToSql(outPathArg) {
  ensureDirs();
  const outPath = outPathArg
    ? path.isAbsolute(outPathArg)
      ? outPathArg
      : path.join(root, outPathArg)
    : path.join(backupsRoot, `local_sync_${timestampTag()}.sql`);
  const lines = [];

  const statePath = path.join(dataDir, "state.json");
  if (fs.existsSync(statePath)) {
    const stWrap = JSON.parse(fs.readFileSync(statePath, "utf8"));
    if (stWrap?.state) {
      const cleaned = { ...stWrap.state };
      delete cleaned.activityLogs;
      lines.push(
        `INSERT OR REPLACE INTO app_state (id, revision, updated_at, state_json) VALUES ('main', ${Number(
          stWrap.revision || 1
        )}, ${sqlLit(stWrap.updatedAt || new Date().toISOString())}, ${sqlLit(
          JSON.stringify(cleaned)
        )});`
      );
    }
  }

  const logsPath = path.join(dataDir, "activity-logs.json");
  if (fs.existsSync(logsPath)) {
    const logs = JSON.parse(fs.readFileSync(logsPath, "utf8"));
    if (Array.isArray(logs)) {
      lines.push("DELETE FROM activity_logs;");
      for (const l of logs) {
        lines.push(
          `INSERT OR IGNORE INTO activity_logs (id, action, actor_email, actor_name, detail, created_at, ip_address, request_url, http_method, status_code, user_agent) VALUES (${sqlLit(
            l.id
          )}, ${sqlLit(l.action)}, ${sqlLit(l.actorEmail)}, ${sqlLit(
            l.actorName
          )}, ${sqlLit(l.detail)}, ${sqlLit(l.createdAt)}, ${sqlLit(
            l.ip || ""
          )}, ${sqlLit(l.url || "")}, ${sqlLit(l.method || "")}, ${Number(
            l.statusCode || 0
          )}, ${sqlLit(l.userAgent || "")});`
        );
      }
    }
  }

  const tracesPath = path.join(dataDir, "access-traces.json");
  if (fs.existsSync(tracesPath)) {
    const tracesMap = JSON.parse(fs.readFileSync(tracesPath, "utf8"));
    if (tracesMap && typeof tracesMap === "object") {
      lines.push("DELETE FROM user_access_traces;");
      for (const t of Object.values(tracesMap)) {
        if (!t?.actorKey) continue;
        lines.push(
          `INSERT OR REPLACE INTO user_access_traces (actor_key, actor_email, actor_name, last_ip, last_url, last_method, last_status, last_user_agent, hit_count, alert_count, updated_at) VALUES (${sqlLit(
            t.actorKey
          )}, ${sqlLit(t.actorEmail || "")}, ${sqlLit(t.actorName || "")}, ${sqlLit(
            t.lastIp || ""
          )}, ${sqlLit(t.lastUrl || "")}, ${sqlLit(t.lastMethod || "")}, ${Number(
            t.lastStatus || 0
          )}, ${sqlLit(t.lastUserAgent || "")}, ${Number(
            t.hitCount || 1
          )}, ${Number(t.alertCount || 0)}, ${sqlLit(
            t.updatedAt || new Date().toISOString()
          )});`
        );
      }
    }
  }

  if (fs.existsSync(mediaDir)) {
    for (const f of fs.readdirSync(mediaDir)) {
      const full = path.join(mediaDir, f);
      if (!fs.statSync(full).isFile()) continue;
      const buf = fs.readFileSync(full);
      const b64 = buf.toString("base64");
      lines.push(
        `INSERT OR REPLACE INTO media_files (filename, mime_type, size_bytes, created_at) VALUES (${sqlLit(
          f
        )}, ${sqlLit(detectMime(f))}, ${buf.byteLength}, ${sqlLit(
          new Date().toISOString()
        )});`
      );
      lines.push(`DELETE FROM media_chunks WHERE filename = ${sqlLit(f)};`);
      let idx = 0;
      for (let i = 0; i < b64.length; i += 700000) {
        lines.push(
          `INSERT INTO media_chunks (filename, chunk_index, data_b64) VALUES (${sqlLit(
            f
          )}, ${idx++}, ${sqlLit(b64.slice(i, i + 700000))});`
        );
      }
    }
  }

  const photosPath = path.join(dataDir, "photos.json");
  if (fs.existsSync(photosPath)) {
    const pStore = JSON.parse(fs.readFileSync(photosPath, "utf8"));
    for (const dt of Object.values(pStore.driveTokens || {})) {
      lines.push(
        `INSERT OR REPLACE INTO user_drive_tokens (user_id, google_email, encrypted_refresh_token, root_folder_id, status, updated_at) VALUES (${sqlLit(
          dt.userId
        )}, ${sqlLit(dt.googleEmail)}, ${sqlLit(
          dt.encryptedRefreshToken
        )}, ${sqlLit(dt.rootFolderId)}, ${sqlLit(dt.status)}, ${sqlLit(
          dt.updatedAt
        )});`
      );
    }
    if (Array.isArray(pStore.photos)) {
      lines.push("DELETE FROM trip_photos;");
      for (const p of pStore.photos) {
        lines.push(
          `INSERT INTO trip_photos (id, trip_id, place_id, uploader_id, uploader_name, uploader_avatar_url, drive_file_id, drive_folder_id, file_name, mime_type, size_bytes, width, height, taken_at, exif_lat, exif_lng, camera_model, match_source, burst_group_id, voter_ids_json, tagged_user_ids_json, is_hidden, caption, created_at) VALUES (${sqlLit(
            p.id
          )}, ${sqlLit(p.tripId)}, ${sqlLit(p.placeId)}, ${sqlLit(
            p.uploaderId
          )}, ${sqlLit(p.uploaderName || "")}, ${sqlLit(
            p.uploaderAvatarUrl || ""
          )}, ${sqlLit(p.driveFileId)}, ${sqlLit(p.driveFolderId || "")}, ${sqlLit(
            p.fileName
          )}, ${sqlLit(p.mimeType || "image/jpeg")}, ${Number(
            p.sizeBytes || 0
          )}, ${p.width ?? "NULL"}, ${p.height ?? "NULL"}, ${sqlLit(
            p.takenAt
          )}, ${p.exifLat ?? "NULL"}, ${p.exifLng ?? "NULL"}, ${sqlLit(
            p.cameraModel || ""
          )}, ${sqlLit(p.matchSource || "unassigned")}, ${sqlLit(
            p.burstGroupId
          )}, ${sqlLit(JSON.stringify(p.voterIds || []))}, ${sqlLit(
            JSON.stringify(p.taggedUserIds || [])
          )}, ${p.isHidden ? 1 : 0}, ${sqlLit(p.caption || "")}, ${sqlLit(
            p.createdAt
          )});`
        );
      }
    }
    for (const sh of Object.values(pStore.shares || {})) {
      lines.push(
        `INSERT OR REPLACE INTO trip_photo_shares (trip_id, share_token, is_enabled, allow_download, created_by, updated_at) VALUES (${sqlLit(
          sh.tripId
        )}, ${sqlLit(sh.shareToken)}, ${sh.isEnabled ? 1 : 0}, ${
          sh.allowDownload ? 1 : 0
        }, 'local-sync', ${sqlLit(sh.updatedAt)});`
      );
    }
  }

  const pushPath = path.join(dataDir, "push-subscriptions.json");
  if (fs.existsSync(pushPath)) {
    const subs = JSON.parse(fs.readFileSync(pushPath, "utf8"));
    if (Array.isArray(subs)) {
      for (const s of subs) {
        lines.push(
          `INSERT OR REPLACE INTO push_subscriptions (endpoint, p256dh, auth, user_id, user_email, platform, updated_at) VALUES (${sqlLit(
            s.endpoint
          )}, ${sqlLit(s.p256dh)}, ${sqlLit(s.auth)}, ${sqlLit(
            s.userId || ""
          )}, ${sqlLit(s.userEmail || "")}, ${sqlLit(
            s.platform || "web"
          )}, ${sqlLit(s.updatedAt || new Date().toISOString())});`
        );
      }
    }
  }

  fs.writeFileSync(outPath, lines.join("\n") + "\n", "utf8");
  console.log(JSON.stringify({ ok: true, outPath, statements: lines.length }));
}

const cmd = process.argv[2];
if (cmd === "import-sql") {
  importFromSql(process.argv[3]);
} else if (cmd === "backup") {
  const dir = backupLocalData();
  console.log(JSON.stringify({ ok: true, backupDir: dir }));
} else if (cmd === "export-sql") {
  exportLocalToSql(process.argv[3]);
} else {
  console.error("Usage: node scripts/db-sync.mjs <import-sql <file>|backup|export-sql [out]>");
  process.exit(1);
}
