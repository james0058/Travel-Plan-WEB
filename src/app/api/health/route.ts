import { NextResponse, connection } from "next/server";
import fs from "fs";
import path from "path";
import { d1First, d1Query, isD1Configured } from "@/lib/cloudflare/d1-client";

const DATA_DIR = path.join(process.cwd(), ".data");
const STATE_FILE = path.join(DATA_DIR, "state.json");
const MEDIA_DIR = path.join(DATA_DIR, "media");

let cachedStaticStats: { staticCount: number; staticBytes: number } | null = null;
let cachedStaticStatsAt = 0;

export async function GET() {
  await connection();
  try {
    if (isD1Configured()) {
      const needStatic =
        !cachedStaticStats || Date.now() - cachedStaticStatsAt > 10 * 60 * 1000;
      const [mainRes, staticRes, weddingRes, stockRes, photoCountRes, logStatsRes] =
        await Promise.all([
          d1Query<{
            revision: number;
            updated_at: string | null;
            state_bytes: number;
            media_count: number;
            media_bytes: number;
          }>(
            `SELECT
              (SELECT revision FROM app_state WHERE id = 'main') AS revision,
              (SELECT updated_at FROM app_state WHERE id = 'main') AS updated_at,
              COALESCE((SELECT LENGTH(state_json) FROM app_state WHERE id = 'main'), 0) AS state_bytes,
              (SELECT COUNT(*) FROM media_files) AS media_count,
              COALESCE((SELECT SUM(size_bytes) FROM media_files), 0) AS media_bytes`
          ).catch(() => null),
          needStatic
            ? d1First<{ static_count: number; static_b64_bytes: number }>(
                "SELECT COUNT(*) AS static_count, COALESCE(SUM(LENGTH(data_b64)), 0) AS static_b64_bytes FROM static_assets"
              ).catch(() => null)
            : Promise.resolve(null),
          d1Query("SELECT 1 AS ok", [], "e21232ea-b036-46f9-8591-84ece5091745").catch(
            () => null
          ),
          d1Query("SELECT 1 AS ok", [], "f1580189-8439-44a6-bf94-82412b2eaf8d").catch(
            () => null
          ),
          d1First<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM trip_photos").catch(
            () => null
          ),
          d1First<{ cnt: number; bytes: number }>(
            "SELECT COUNT(*) AS cnt, COALESCE(SUM(LENGTH(id) + LENGTH(action) + LENGTH(actor_email) + LENGTH(actor_name) + LENGTH(detail) + LENGTH(created_at)), 0) AS bytes FROM activity_logs"
          ).catch(() => null),
        ]);

      if (needStatic && staticRes) {
        cachedStaticStats = {
          staticCount: Number(staticRes.static_count || 0),
          staticBytes: Number(staticRes.static_b64_bytes || 0),
        };
        cachedStaticStatsAt = Date.now();
      }

      const row = mainRes?.results?.[0] || null;
      const puffytripBytes = Number(mainRes?.meta?.size_after || 0);
      const databases = [{ name: "puffytrip-db", bytes: puffytripBytes }];
      if (weddingRes?.meta?.size_after != null) {
        databases.push({
          name: "thida-wedding-db",
          bytes: Number(weddingRes.meta.size_after || 0),
        });
      }
      if (stockRes?.meta?.size_after != null) {
        databases.push({
          name: "stock",
          bytes: Number(stockRes.meta.size_after || 0),
        });
      }
      const totalUsedBytes = databases.reduce((sum, item) => sum + item.bytes, 0);
      const limitBytes = 5 * 1000 * 1000 * 1000;
      const perDbLimitBytes = 500 * 1000 * 1000;

      return NextResponse.json({
        ok: true,
        revision: row ? Number(row.revision || 0) : 0,
        updatedAt: row ? row.updated_at : null,
        database: "cloudflare-d1",
        driveConfigured: Boolean(
          process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID &&
            process.env.GOOGLE_CLIENT_SECRET &&
            process.env.TOKEN_ENCRYPTION_KEY
        ),
        photoCount: Number(photoCountRes?.cnt || 0),
        activityLogCount: Number(logStatsRes?.cnt || 0),
        storage: {
          usedBytes: puffytripBytes,
          totalUsedBytes,
          limitBytes,
          perDbLimitBytes,
          databases,
          breakdown: {
            appStateBytes: Number(row?.state_bytes || 0),
            activityLogBytes: Number(logStatsRes?.bytes || 0),
            activityLogCount: Number(logStatsRes?.cnt || 0),
            mediaBytes: Number(row?.media_bytes || 0),
            mediaCount: Number(row?.media_count || 0),
            staticBytes: cachedStaticStats?.staticBytes || 0,
            staticCount: cachedStaticStats?.staticCount || 0,
          },
        },
      });
    }

    let revision = 0;
    let updatedAt: string | null = null;
    let appStateBytes = 0;
    if (fs.existsSync(STATE_FILE)) {
      appStateBytes = fs.statSync(STATE_FILE).size;
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) as {
        revision?: number;
        updatedAt?: string | null;
      };
      revision = Number(parsed.revision || 0);
      updatedAt = parsed.updatedAt || null;
    }

    let mediaBytes = 0;
    let mediaCount = 0;
    if (fs.existsSync(MEDIA_DIR)) {
      for (const name of fs.readdirSync(MEDIA_DIR)) {
        const full = path.join(MEDIA_DIR, name);
        try {
          const st = fs.statSync(full);
          if (st.isFile()) {
            mediaCount += 1;
            mediaBytes += st.size;
          }
        } catch {
          // Ignore unreadable entry
        }
      }
    }

    let limitBytes = 500 * 1024 * 1024;
    let diskTotalBytes = 0;
    let diskFreeBytes = 0;
    try {
      const targetDir = fs.existsSync(DATA_DIR) ? DATA_DIR : process.cwd();
      const sfs = fs.statfsSync(targetDir);
      diskTotalBytes = Number(sfs.blocks) * Number(sfs.bsize);
      diskFreeBytes = Number(sfs.bavail) * Number(sfs.bsize);
      if (diskTotalBytes > 0) {
        limitBytes = diskTotalBytes;
      }
    } catch {
      // Fallback to 500 MB virtual quota
    }

    const usedBytes = appStateBytes + mediaBytes;

    return NextResponse.json({
      ok: true,
      revision,
      updatedAt,
      database: "local-json",
      driveConfigured: Boolean(
        process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID &&
          process.env.GOOGLE_CLIENT_SECRET &&
          process.env.TOKEN_ENCRYPTION_KEY
      ),
      storage: {
        usedBytes,
        limitBytes,
        diskFreeBytes,
        breakdown: {
          appStateBytes,
          mediaBytes,
          mediaCount,
          staticBytes: 0,
          staticCount: 0,
        },
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, revision: 0, updatedAt: null, database: "unknown" },
      { status: 500 }
    );
  }
}
