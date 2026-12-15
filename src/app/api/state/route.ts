import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { ADMIN_EMAILS, getVerifiedSessionFromRequest } from "@/lib/auth/session";
import { d1First, d1Query, isD1Configured } from "@/lib/cloudflare/d1-client";
import {
  dispatchPushForStateDiffD1,
  mirrorStateTablesToD1,
} from "@/lib/cloudflare/d1-sync";
import { dispatchPushForStateDiffDocker } from "@/lib/push/docker-push-store";
import {
  logBlockedRequest,
  recordRequestTrace,
} from "@/lib/security/access-logger";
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

function applyNonAdminStateGuards(
  session: { uid: string; email: string },
  prevState: Partial<SharedTripDatabase> | null,
  nextState: Record<string, unknown>
): NextResponse | null {
  if (!prevState) return null;
  const prevUsers = Array.isArray(prevState.users) ? prevState.users : [];
  const actorRec = prevUsers.find(
    (u) =>
      u?.id === session.uid ||
      String(u?.email || "").trim().toLowerCase() === session.email
  );
  if (actorRec?.status === "suspended") {
    return NextResponse.json(
      { error: "บัญชีถูกระงับการใช้งานชั่วคราว" },
      { status: 403 }
    );
  }

  const prevTrips = Array.isArray(prevState.trips) ? prevState.trips : [];
  const nextTrips = Array.isArray(nextState.trips) ? nextState.trips : [];
  const nextTripIds = new Set(
    nextTrips.map((t) => (t as { id?: string })?.id).filter(Boolean)
  );
  for (const pt of prevTrips) {
    if (pt?.id && !nextTripIds.has(pt.id) && pt.ownerId !== session.uid) {
      return NextResponse.json(
        { error: "เฉพาะหัวหน้าทริปหรือ Admin เท่านั้นที่ลบทริปนี้ได้" },
        { status: 403 }
      );
    }
  }

  if (Array.isArray(nextState.users)) {
    const prevUserByKey = new Map<string, (typeof prevUsers)[number]>();
    for (const pu of prevUsers) {
      if (pu?.id) prevUserByKey.set(`id:${pu.id}`, pu);
      if (pu?.email) prevUserByKey.set(`em:${String(pu.email).toLowerCase()}`, pu);
    }
    nextState.users = nextState.users.map((uRaw) => {
      const u = uRaw as Record<string, unknown>;
      const emLower = String(u?.email || "").trim().toLowerCase();
      const prevU =
        prevUserByKey.get(`id:${String(u?.id || "")}`) ||
        prevUserByKey.get(`em:${emLower}`);
      return {
        ...u,
        role: ADMIN_EMAILS.includes(emLower) ? "admin" : prevU?.role || "user",
        status: prevU?.status || "active",
      };
    });
  }
  return null;
}

export async function GET(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    await logBlockedRequest(request, 401, "Unauthenticated state read");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  void recordRequestTrace({
    request,
    session,
    action: "api_access",
    statusCode: 200,
    writeActivityRow: false,
    traceMinIntervalMs: 120_000,
  });

  if (isD1Configured()) {
    try {
      const row = await d1First<{
        revision: number;
        updated_at: string | null;
        state_json: string;
      }>("SELECT revision, updated_at, state_json FROM app_state WHERE id = ?", [
        "main",
      ]);
      if (!row) {
        return NextResponse.json({ revision: 0, updatedAt: null, state: null });
      }
      return NextResponse.json({
        revision: Number(row.revision),
        updatedAt: row.updated_at,
        state: JSON.parse(row.state_json),
      });
    } catch {
      return NextResponse.json(
        { error: "ไม่สามารถอ่านข้อมูลจาก D1 ได้" },
        { status: 500 }
      );
    }
  }

  return NextResponse.json(readState());
}

export async function PUT(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    await logBlockedRequest(request, 401, "Unauthenticated state write");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const isAdmin = ADMIN_EMAILS.includes(session.email);

  try {
    const body = (await request.json()) as {
      state?: Record<string, unknown>;
      baseRevision?: number;
    };
    if (!body || !body.state || typeof body.state !== "object") {
      return NextResponse.json({ error: "Missing state payload" }, { status: 400 });
    }

    if (isD1Configured()) {
      const existing = await d1First<{
        revision: number;
        state_json: string;
      }>("SELECT revision, state_json FROM app_state WHERE id = ?", ["main"]);
      const prevState = existing?.state_json
        ? (JSON.parse(existing.state_json) as Partial<SharedTripDatabase>)
        : null;

      if (!isAdmin) {
        const guardErr = applyNonAdminStateGuards(session, prevState, body.state);
        if (guardErr) {
          await logBlockedRequest(request, guardErr.status, "Blocked state mutation", session);
          return guardErr;
        }
      }

      const nextRevision = (existing ? Number(existing.revision) : 0) + 1;
      const updatedAt = new Date().toISOString();

      const incomingLogs = Array.isArray(body.state.activityLogs)
        ? (body.state.activityLogs as SharedTripDatabase["activityLogs"])
        : [];
      const legacyLogs = Array.isArray(prevState?.activityLogs)
        ? prevState.activityLogs
        : [];
      const stateForStorage = { ...body.state };
      delete stateForStorage.activityLogs;

      await d1Query(
        "INSERT OR REPLACE INTO app_state (id, revision, updated_at, state_json) VALUES (?, ?, ?, ?)",
        ["main", nextRevision, updatedAt, JSON.stringify(stateForStorage)]
      );

      await mirrorStateTablesToD1({
        ...(stateForStorage as Partial<SharedTripDatabase>),
        activityLogs: [...incomingLogs, ...legacyLogs],
      });

      if (prevState) {
        void dispatchPushForStateDiffD1(
          prevState,
          body.state as Partial<SharedTripDatabase>
        ).catch(() => {});
      }
      void recordRequestTrace({
        request,
        session,
        action: "api_access",
        statusCode: 200,
        writeActivityRow: false,
        traceMinIntervalMs: 30_000,
      });

      return NextResponse.json({ ok: true, revision: nextRevision, updatedAt });
    }

    const current = readState();
    const prevLocalState =
      (current.state as Partial<SharedTripDatabase> | null) || null;
    if (!isAdmin) {
      const guardErr = applyNonAdminStateGuards(session, prevLocalState, body.state);
      if (guardErr) {
        await logBlockedRequest(request, guardErr.status, "Blocked state mutation", session);
        return guardErr;
      }
    }
    void recordRequestTrace({
      request,
      session,
      action: "api_access",
      statusCode: 200,
      writeActivityRow: false,
      traceMinIntervalMs: 30_000,
    });

    const nextRevision = (current.revision || 0) + 1;
    const updatedAt = new Date().toISOString();
    const record = {
      revision: nextRevision,
      updatedAt,
      state: body.state,
    };

    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmpFile = `${STATE_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(record), "utf8");
      fs.renameSync(tmpFile, STATE_FILE);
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
    return NextResponse.json({ error: "Cannot save state" }, { status: 500 });
  }
}
