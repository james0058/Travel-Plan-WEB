import { NextResponse, connection } from "next/server";
import fs from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), ".data");
const STATE_FILE = path.join(DATA_DIR, "state.json");
const MEDIA_DIR = path.join(DATA_DIR, "media");

export async function GET() {
  await connection();
  try {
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
      { ok: false, revision: 0, updatedAt: null, database: "local-json" },
      { status: 500 }
    );
  }
}
