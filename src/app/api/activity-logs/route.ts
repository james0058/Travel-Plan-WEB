import { NextResponse } from "next/server";
import {
  ADMIN_EMAILS,
  getVerifiedSessionFromRequest,
} from "@/lib/auth/session";
import { d1Query, isD1Configured } from "@/lib/cloudflare/d1-client";
import {
  MAX_LOGS_PER_USER,
  ensureAccessLogSchemaD1,
  getActivityLogCountsD1,
  upsertActivityLogsAndTrimD1,
} from "@/lib/cloudflare/d1-sync";
import {
  clearAccessTracesByMode,
  getClientIpFromRequest,
  listAllAccessTraces,
  logBlockedRequest,
  normalizeStoredLog,
  readLogsFromDisk,
  recordRequestTrace,
  summarizeUserAgent,
  trimPerUserCap,
  writeLogsToDisk,
  type StoredActivityLog,
} from "@/lib/security/access-logger";

function computeCounts(logs: StoredActivityLog[]) {
  const userCounts: Record<string, number> = {};
  for (const log of logs) {
    const email = log.actorEmail.toLowerCase();
    userCounts[email] = (userCounts[email] || 0) + 1;
  }
  return { userCounts, totalCount: logs.length };
}

function getSafeRefererPath(request: Request): string {
  const ref = request.headers.get("referer");
  if (!ref) return "";
  try {
    const u = new URL(ref);
    return `${u.pathname}${u.search}`.slice(0, 300);
  } catch {
    return "";
  }
}

export async function GET(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    await logBlockedRequest(request, 401, "Unauthenticated logs read");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!ADMIN_EMAILS.includes(session.email)) {
    await logBlockedRequest(request, 403, "Non-admin logs read", session);
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const emailFilter = (url.searchParams.get("email") || "").trim().toLowerCase();
  const countsOnly = url.searchParams.get("countsOnly") === "1";
  const lite = url.searchParams.get("lite") === "1";
  const rawLimit = Number(
    url.searchParams.get("limit") || (emailFilter ? MAX_LOGS_PER_USER : 300)
  );
  const limit = Math.max(
    1,
    Math.min(MAX_LOGS_PER_USER, Number.isFinite(rawLimit) ? rawLimit : 300)
  );

  const accessTraces = lite ? [] : await listAllAccessTraces();

  if (isD1Configured()) {
    await ensureAccessLogSchemaD1();
    const { userCounts, totalCount } = lite
      ? { userCounts: {}, totalCount: 0 }
      : await getActivityLogCountsD1();
    if (countsOnly) {
      return NextResponse.json({
        ok: true,
        logs: [],
        userCounts,
        totalCount,
        maxPerUser: MAX_LOGS_PER_USER,
        accessTraces,
      });
    }
    const rowsRes = emailFilter
      ? await d1Query<StoredActivityLog>(
          `SELECT id, action, actor_email AS actorEmail, actor_name AS actorName, detail, created_at AS createdAt,
                  ip_address AS ip, request_url AS url, http_method AS method, status_code AS statusCode, user_agent AS userAgent
           FROM activity_logs
           WHERE LOWER(actor_email) = ?
           ORDER BY created_at DESC
           LIMIT ?`,
          [emailFilter, limit]
        )
      : await d1Query<StoredActivityLog>(
          `SELECT id, action, actor_email AS actorEmail, actor_name AS actorName, detail, created_at AS createdAt,
                  ip_address AS ip, request_url AS url, http_method AS method, status_code AS statusCode, user_agent AS userAgent
           FROM activity_logs
           ORDER BY created_at DESC
           LIMIT ?`,
          [limit]
        );
    const logs = rowsRes.results || [];
    return NextResponse.json({
      ok: true,
      logs,
      userCounts,
      totalCount: lite ? logs.length : totalCount,
      maxPerUser: MAX_LOGS_PER_USER,
      accessTraces,
    });
  }

  const allLogs = readLogsFromDisk();
  if (lite) {
    const filtered = emailFilter
      ? allLogs.filter((l) => l.actorEmail.toLowerCase() === emailFilter)
      : allLogs;
    const sliced = filtered.slice(0, limit);
    return NextResponse.json({
      ok: true,
      logs: sliced,
      userCounts: {},
      totalCount: sliced.length,
      maxPerUser: MAX_LOGS_PER_USER,
    });
  }

  const { userCounts, totalCount } = computeCounts(allLogs);

  if (countsOnly) {
    return NextResponse.json({
      ok: true,
      logs: [],
      userCounts,
      totalCount,
      maxPerUser: MAX_LOGS_PER_USER,
      accessTraces,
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
    accessTraces,
  });
}

export async function POST(request: Request) {
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    await logBlockedRequest(request, 401, "Unauthenticated log write");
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

    const ip = getClientIpFromRequest(request);
    const userAgent = summarizeUserAgent(request);
    const refererPath = getSafeRefererPath(request);

    const incoming = incomingRaw
      .map((raw) => {
        if (!raw || typeof raw !== "object") return null;
        const r = raw as Record<string, unknown>;
        const pageUrl =
          String(r.url || "").trim().slice(0, 300) || refererPath || "/";
        const method =
          String(r.method || "").trim().toUpperCase() ||
          (r.action === "page_view" ? "GET" : "POST");
        return normalizeStoredLog({
          ...r,
          actorEmail: session.email,
          actorName: session.name,
          ip,
          url: pageUrl,
          method,
          statusCode: Number(r.statusCode || 200),
          userAgent,
        });
      })
      .filter((x): x is StoredActivityLog => x !== null);

    if (incoming.length === 0) {
      return NextResponse.json({ error: "No valid logs provided" }, { status: 400 });
    }

    const latest = incoming[0];
    await recordRequestTrace({
      request,
      session,
      action: (latest.action as "page_view") || "api_access",
      statusCode: latest.statusCode || 200,
      urlOverride: latest.url || refererPath || "/",
      methodOverride: latest.method || "GET",
      writeActivityRow: false,
    });

    if (isD1Configured()) {
      const inserted = await upsertActivityLogsAndTrimD1(incoming);
      return NextResponse.json({ ok: true, inserted });
    }

    const existing = readLogsFromDisk();
    const byId = new Map<string, StoredActivityLog>();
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
    await logBlockedRequest(request, 401, "Unauthenticated logs delete");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!ADMIN_EMAILS.includes(session.email)) {
    await logBlockedRequest(request, 403, "Non-admin logs delete", session);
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
    await ensureAccessLogSchemaD1();
    let delResult;
    if (mode === "all") {
      delResult = await d1Query("DELETE FROM activity_logs");
      await clearAccessTracesByMode("all");
    } else if (mode === "anon") {
      delResult = await d1Query(
        "DELETE FROM activity_logs WHERE actor_email LIKE 'anon:%' OR action = 'security_alert'"
      );
      await clearAccessTracesByMode("anon");
    } else if (mode === "older_than" && cutoffIso) {
      delResult = await d1Query(
        "DELETE FROM activity_logs WHERE created_at < ?",
        [cutoffIso]
      );
      await clearAccessTracesByMode("older_than", undefined, cutoffIso);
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
        await clearAccessTracesByMode("user", targetEmail);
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
  let remaining: StoredActivityLog[] = existing;
  if (mode === "all") {
    remaining = [];
    await clearAccessTracesByMode("all");
  } else if (mode === "anon") {
    remaining = existing.filter(
      (l) => !l.actorEmail.startsWith("anon:") && l.action !== "security_alert"
    );
    await clearAccessTracesByMode("anon");
  } else if (mode === "older_than" && cutoffIso) {
    remaining = existing.filter((l) => (l.createdAt || "") >= cutoffIso);
    await clearAccessTracesByMode("older_than", undefined, cutoffIso);
  } else if (mode === "user" && targetEmail) {
    if (cutoffIso) {
      remaining = existing.filter(
        (l) =>
          l.actorEmail.toLowerCase() !== targetEmail ||
          (l.createdAt || "") >= cutoffIso
      );
    } else {
      remaining = existing.filter((l) => l.actorEmail.toLowerCase() !== targetEmail);
      await clearAccessTracesByMode("user", targetEmail);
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
