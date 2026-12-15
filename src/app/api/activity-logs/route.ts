import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import {
  ADMIN_EMAILS,
  getVerifiedSessionFromRequest,
} from "@/lib/auth/session";
import { d1Query, isD1Configured } from "@/lib/cloudflare/d1-client";
import {
  MAX_LOGS_PER_USER,
  getActivityLogCountsD1,
  upsertActivityLogsAndTrimD1,
} from "@/lib/cloudflare/d1-sync";

const DATA_DIR = path.join(process.cwd(), ".data");
const STATE_FILE = path.join(DATA_DIR, "state.json");
const LOGS_FILE = path.join(DATA_DIR, "activity-logs.json");

interface StoredLog {
  id: string;
  action: string;
  actorEmail: string;
  actorName: string;
  detail: string;
  createdAt: string;
}

function normalizeLog(raw: unknown): StoredLog | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = String(r.id || "").trim();
  const actorEmail = String(r.actorEmail || r.actor_email || "")
    .trim()
    .toLowerCase();
  if (!id || !actorEmail) return null;
  return {
    id,
    action: String(r.action || "login"),
    actorEmail,
    actorName: String(r.actorName || r.actor_name || actorEmail),
    detail: String(r.detail || ""),
    createdAt: String(r.createdAt || r.created_at || new Date().toISOString()),
  };
}

function trimPerUserCap(logs: StoredLog[]): StoredLog[] {
  const sorted = [...logs].sort((a, b) =>
    (b.createdAt || "").localeCompare(a.createdAt || "")
  );
  const perUserCount = new Map<string, number>();
  const kept: StoredLog[] = [];
  for (const log of sorted) {
    const email = log.actorEmail.toLowerCase();
    const cur = perUserCount.get(email) || 0;
    if (cur < MAX_LOGS_PER_USER) {
      kept.push(log);
      perUserCount.set(email, cur + 1);
    }
  }
  return kept;
}

function readLogsFromDisk(): StoredLog[] {
  try {
    let logs: StoredLog[] = [];
    if (fs.existsSync(LOGS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LOGS_FILE, "utf8"));
      if (Array.isArray(parsed)) {
        logs = parsed.map(normalizeLog).filter((x): x is StoredLog => x !== null);
      }
    }
    if (fs.existsSync(STATE_FILE)) {
      const st = JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) as {
        state?: Record<string, unknown>;
      };
      if (
        st?.state &&
        Array.isArray(st.state.activityLogs) &&
        st.state.activityLogs.length > 0
      ) {
        const legacy = st.state.activityLogs
          .map(normalizeLog)
          .filter((x): x is StoredLog => x !== null);
        const byId = new Map<string, StoredLog>();
        for (const l of [...logs, ...legacy]) {
          if (!byId.has(l.id)) byId.set(l.id, l);
        }
        logs = trimPerUserCap(Array.from(byId.values()));
        writeLogsToDisk(logs);
        delete st.state.activityLogs;
        fs.writeFileSync(STATE_FILE, JSON.stringify(st), "utf8");
      }
    }
    return logs;
  } catch {
    return [];
  }
}

function writeLogsToDisk(logs: StoredLog[]) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(LOGS_FILE, JSON.stringify(logs), "utf8");
  } catch {
    // Ignore read-only fallback
  }
}

function computeCounts(logs: StoredLog[]) {
  const userCounts: Record<string, number> = {};
  for (const log of logs) {
    const email = log.actorEmail.toLowerCase();
    userCounts[email] = (userCounts[email] || 0) + 1;
  }
  return { userCounts, totalCount: logs.length };
}

export async function GET(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!ADMIN_EMAILS.includes(session.email)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const emailFilter = (url.searchParams.get("email") || "").trim().toLowerCase();
  const countsOnly = url.searchParams.get("countsOnly") === "1";
  const rawLimit = Number(
    url.searchParams.get("limit") || (emailFilter ? MAX_LOGS_PER_USER : 300)
  );
  const limit = Math.max(
    1,
    Math.min(MAX_LOGS_PER_USER, Number.isFinite(rawLimit) ? rawLimit : 300)
  );

  if (isD1Configured()) {
    const { userCounts, totalCount } = await getActivityLogCountsD1();
    if (countsOnly) {
      return NextResponse.json({
        ok: true,
        logs: [],
        userCounts,
        totalCount,
        maxPerUser: MAX_LOGS_PER_USER,
      });
    }
    const rowsRes = emailFilter
      ? await d1Query<StoredLog>(
          `SELECT id, action, actor_email AS actorEmail, actor_name AS actorName, detail, created_at AS createdAt
           FROM activity_logs
           WHERE LOWER(actor_email) = ?
           ORDER BY created_at DESC
           LIMIT ?`,
          [emailFilter, limit]
        )
      : await d1Query<StoredLog>(
          `SELECT id, action, actor_email AS actorEmail, actor_name AS actorName, detail, created_at AS createdAt
           FROM activity_logs
           ORDER BY created_at DESC
           LIMIT ?`,
          [limit]
        );
    return NextResponse.json({
      ok: true,
      logs: rowsRes.results || [],
      userCounts,
      totalCount,
      maxPerUser: MAX_LOGS_PER_USER,
    });
  }

  const allLogs = readLogsFromDisk();
  const { userCounts, totalCount } = computeCounts(allLogs);

  if (countsOnly) {
    return NextResponse.json({
      ok: true,
      logs: [],
      userCounts,
      totalCount,
      maxPerUser: MAX_LOGS_PER_USER,
    });
  }

  const filtered = emailFilter
    ? allLogs.filter((l) => l.actorEmail.toLowerCase() === emailFilter)
    : allLogs;

  return NextResponse.json({
    ok: true,
    logs: filtered.slice(0, limit),
    userCounts,
    totalCount,
    maxPerUser: MAX_LOGS_PER_USER,
  });
}

export async function POST(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = (await request.json().catch(() => null)) as {
      log?: unknown;
      logs?: unknown[];
    } | null;
    const incomingRaw = Array.isArray(body?.logs)
      ? body.logs
      : body?.log
      ? [body.log]
      : [];
    const incoming = incomingRaw
      .map((raw) =>
        raw && typeof raw === "object"
          ? normalizeLog({
              ...(raw as Record<string, unknown>),
              actorEmail: session.email,
              actorName: session.name,
            })
          : null
      )
      .filter((x): x is StoredLog => x !== null);
    if (incoming.length === 0) {
      return NextResponse.json({ error: "No valid logs provided" }, { status: 400 });
    }

    if (isD1Configured()) {
      const inserted = await upsertActivityLogsAndTrimD1(incoming);
      return NextResponse.json({ ok: true, inserted });
    }

    const existing = readLogsFromDisk();
    const byId = new Map<string, StoredLog>();
    for (const l of [...incoming, ...existing]) {
      if (!byId.has(l.id)) byId.set(l.id, l);
    }
    const nextLogs = trimPerUserCap(Array.from(byId.values()));
    writeLogsToDisk(nextLogs);
    return NextResponse.json({ ok: true, inserted: incoming.length });
  } catch {
    return NextResponse.json({ error: "Failed to save logs" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!ADMIN_EMAILS.includes(session.email)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const body = (await request.json().catch(() => null)) as {
    mode?: string;
    email?: string;
    olderThanDays?: number;
  } | null;

  const mode = String(body?.mode || url.searchParams.get("mode") || "").trim();
  const targetEmail = String(body?.email || url.searchParams.get("email") || "")
    .trim()
    .toLowerCase();
  const olderThanDays = Number(
    body?.olderThanDays ?? url.searchParams.get("olderThanDays") ?? 0
  );
  const cutoffIso =
    Number.isFinite(olderThanDays) && olderThanDays > 0
      ? new Date(Date.now() - olderThanDays * 86_400_000).toISOString()
      : "";

  if (isD1Configured()) {
    let delResult;
    if (mode === "all") {
      delResult = await d1Query("DELETE FROM activity_logs");
    } else if (mode === "older_than" && cutoffIso) {
      delResult = await d1Query(
        "DELETE FROM activity_logs WHERE created_at < ?",
        [cutoffIso]
      );
    } else if (mode === "user" && targetEmail) {
      if (cutoffIso) {
        delResult = await d1Query(
          "DELETE FROM activity_logs WHERE LOWER(actor_email) = ? AND created_at < ?",
          [targetEmail, cutoffIso]
        );
      } else {
        delResult = await d1Query(
          "DELETE FROM activity_logs WHERE LOWER(actor_email) = ?",
          [targetEmail]
        );
      }
    } else {
      return NextResponse.json({ error: "Invalid clear mode" }, { status: 400 });
    }
    const { userCounts, totalCount } = await getActivityLogCountsD1();
    return NextResponse.json({
      ok: true,
      deletedCount: Number(delResult.meta?.changes || 0),
      remainingCount: totalCount,
      userCounts,
      totalCount,
      maxPerUser: MAX_LOGS_PER_USER,
    });
  }

  const existing = readLogsFromDisk();
  let remaining: StoredLog[] = existing;
  if (mode === "all") {
    remaining = [];
  } else if (mode === "older_than" && cutoffIso) {
    remaining = existing.filter((l) => (l.createdAt || "") >= cutoffIso);
  } else if (mode === "user" && targetEmail) {
    if (cutoffIso) {
      remaining = existing.filter(
        (l) =>
          l.actorEmail.toLowerCase() !== targetEmail ||
          (l.createdAt || "") >= cutoffIso
      );
    } else {
      remaining = existing.filter((l) => l.actorEmail.toLowerCase() !== targetEmail);
    }
  } else {
    return NextResponse.json({ error: "Invalid clear mode" }, { status: 400 });
  }

  const deletedCount = existing.length - remaining.length;
  writeLogsToDisk(remaining);
  const { userCounts, totalCount } = computeCounts(remaining);

  return NextResponse.json({
    ok: true,
    deletedCount,
    remainingCount: totalCount,
    userCounts,
    totalCount,
    maxPerUser: MAX_LOGS_PER_USER,
  });
}
