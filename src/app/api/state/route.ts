import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getVerifiedSessionFromRequest } from "@/lib/auth/session";
import { dispatchPushForStateDiffDocker } from "@/lib/push/docker-push-store";
import type { SharedTripDatabase } from "@/lib/store/seed-demo";

const DATA_DIR = path.join(process.cwd(), ".data");
const STATE_FILE = path.join(DATA_DIR, "state.json");

function readState(): { revision: number; updatedAt: string | null; state: unknown } {
  try {
    if (!fs.existsSync(STATE_FILE)) {
      return { revision: 0, updatedAt: null, state: null };
    }
    return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  } catch {
    return { revision: 0, updatedAt: null, state: null };
  }
}

export async function GET(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json(readState());
}

export async function PUT(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = (await request.json()) as {
      state?: unknown;
      baseRevision?: number;
    };
    if (!body || !body.state || typeof body.state !== "object") {
      return NextResponse.json({ error: "Missing state payload" }, { status: 400 });
    }
    const current = readState();
    const nextRevision = (current.revision || 0) + 1;
    const updatedAt = new Date().toISOString();
    const record = {
      revision: nextRevision,
      updatedAt,
      state: body.state,
    };

    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(STATE_FILE, JSON.stringify(record), "utf8");
    } catch {
      // Read-only filesystem fallback
    }

    if (current.state) {
      void dispatchPushForStateDiffDocker(
        current.state as Partial<SharedTripDatabase>,
        body.state as Partial<SharedTripDatabase>
      ).catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      revision: nextRevision,
      updatedAt,
    });
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}
