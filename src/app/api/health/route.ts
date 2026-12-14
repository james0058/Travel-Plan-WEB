import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const STATE_FILE = path.join(process.cwd(), ".data", "state.json");

export async function GET() {
  try {
    let revision = 0;
    let updatedAt: string | null = null;
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) as {
        revision?: number;
        updatedAt?: string | null;
      };
      revision = Number(parsed.revision || 0);
      updatedAt = parsed.updatedAt || null;
    }
    return NextResponse.json({
      ok: true,
      revision,
      updatedAt,
      database: "local-json",
    });
  } catch {
    return NextResponse.json(
      { ok: false, revision: 0, updatedAt: null, database: "local-json" },
      { status: 500 }
    );
  }
}
