import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { VerifiedSession } from "@/lib/auth/session";
import { d1Query, isD1Configured } from "@/lib/cloudflare/d1-client";
import {
  MAX_LOGS_PER_USER,
  ensureAccessLogSchemaD1,
  upsertActivityLogsAndTrimD1,
} from "@/lib/cloudflare/d1-sync";
import type { ActivityLogAction, UserAccessTrace } from "@/types/trip";

const DATA_DIR = path.join(process.cwd(), ".data");
const STATE_FILE = path.join(DATA_DIR, "state.json");
const LOGS_FILE = path.join(DATA_DIR, "activity-logs.json");
const TRACES_FILE = path.join(DATA_DIR, "access-traces.json");
const MAX_ANON_TRACES = 250;

export const ANON_ACTOR_EMAIL = "anonymous@intruder.local";

export interface StoredActivityLog {
  id: string;
  action: string;
  actorEmail: string;
  actorName: string;
  detail: string;
  createdAt: string;
  ip?: string;
  url?: string;
  method?: string;
  statusCode?: number;
  userAgent?: string;
}

const recentThrottleMap = new Map<string, number>();

function checkThrottle(key: string, windowMs: number): boolean {
  if (!key || windowMs <= 0) return false;
  const now = Date.now();
  const prev = recentThrottleMap.get(key) || 0;
  if (now - prev < windowMs) return true;
  if (recentThrottleMap.size > 2000) {
    for (const [k, ts] of recentThrottleMap.entries()) {
      if (now - ts > 300_000) recentThrottleMap.delete(k);
    }
    if (recentThrottleMap.size > 2500) recentThrottleMap.clear();
  }
  recentThrottleMap.set(key, now);
  return false;
}

export function getClientIpFromRequest(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip");
  const trueIp = request.headers.get("true-client-ip");
  const xff = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");

  const raw =
    cfIp ||
    trueIp ||
    (xff ? xff.split(",")[0] : "") ||
    realIp ||
    "";

  let ip = String(raw || "").trim();
  if (!ip) return "unknown";
  if (ip.startsWith("::ffff:")) {
    ip = ip.slice(7);
  }
  if (ip === "::1") return "127.0.0.1";
  return ip.slice(0, 64);
}

export function summarizeUserAgent(request: Request): string {
  const ua = String(request.headers.get("user-agent") || "").trim();
  if (!ua) return "";
  let browser = "Browser";
  if (/curl|wget|python|httpie|postman|insomnia|bot|spider|scanner/i.test(ua)) {
    browser = ua.split(/[\s/]/)[0] || "CLI/Bot";
  } else if (/Edg\//i.test(ua)) {
    browser = "Edge";
  } else if (/OPR\//i.test(ua)) {
    browser = "Opera";
  } else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) {
    browser = "Chrome";
  } else if (/Firefox\//i.test(ua)) {
    browser = "Firefox";
  } else if (/Safari\//i.test(ua)) {
    browser = "Safari";
  }

  let os = "";
  if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Macintosh|Mac OS X/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  const label = os ? `${browser} / ${os}` : browser;
  const snippet = ua.slice(0, 120);
  return label === snippet ? snippet : `${label} (${snippet})`;
}

export function getRequestPathWithQuery(
  request: Request,
  urlOverride?: string
): string {
  if (urlOverride) {
    const cleaned = String(urlOverride).trim();
    if (cleaned) return cleaned.slice(0, 300);
  }
  try {
    const u = new URL(request.url);
    return `${u.pathname}${u.search}`.slice(0, 300) || "/";
  } catch {
    return "/";
  }
}

export function normalizeStoredLog(raw: unknown): StoredActivityLog | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = String(r.id || "").trim();
  const actorEmail = String(r.actorEmail || r.actor_email || "")
    .trim()
    .toLowerCase();
  if (!id || !actorEmail) return null;

  const ip = String(r.ip || r.ip_address || "").trim();
  const url = String(r.url || r.request_url || "").trim();
  const method = String(r.method || r.http_method || "").trim().toUpperCase();
  const statusRaw = Number(r.statusCode ?? r.status_code ?? 0);
  const statusCode = Number.isFinite(statusRaw) && statusRaw > 0 ? statusRaw : undefined;
  const userAgent = String(r.userAgent || r.user_agent || "").trim();

  return {
    id,
    action: String(r.action || "login"),
    actorEmail,
    actorName: String(r.actorName || r.actor_name || actorEmail),
    detail: String(r.detail || ""),
    createdAt: String(r.createdAt || r.created_at || new Date().toISOString()),
    ...(ip ? { ip } : {}),
    ...(url ? { url } : {}),
    ...(method ? { method } : {}),
    ...(statusCode ? { statusCode } : {}),
    ...(userAgent ? { userAgent } : {}),
  };
}

export function trimPerUserCap(logs: StoredActivityLog[]): StoredActivityLog[] {
  const sorted = [...logs].sort((a, b) =>
    (b.createdAt || "").localeCompare(a.createdAt || "")
  );
  const perUserCount = new Map<string, number>();
  const kept: StoredActivityLog[] = [];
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

export function readLogsFromDisk(): StoredActivityLog[] {
  try {
    let logs: StoredActivityLog[] = [];
    if (fs.existsSync(LOGS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LOGS_FILE, "utf8"));
      if (Array.isArray(parsed)) {
        logs = parsed
          .map(normalizeStoredLog)
          .filter((x): x is StoredActivityLog => x !== null);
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
          .map(normalizeStoredLog)
          .filter((x): x is StoredActivityLog => x !== null);
        const byId = new Map<string, StoredActivityLog>();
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

export function writeLogsToDisk(logs: StoredActivityLog[]): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(LOGS_FILE, JSON.stringify(logs), "utf8");
  } catch {
    // Ignore read-only fallback
  }
}

export function readAccessTracesFromDisk(): Record<string, UserAccessTrace> {
  try {
    if (!fs.existsSync(TRACES_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(TRACES_FILE, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeAccessTracesToDisk(
  traces: Record<string, UserAccessTrace>
): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const entries = Object.entries(traces);
    const anonEntries = entries
      .filter(([k]) => k.startsWith("anon:"))
      .sort((a, b) => (b[1].updatedAt || "").localeCompare(a[1].updatedAt || ""));
    if (anonEntries.length > MAX_ANON_TRACES) {
      const keepAnon = new Set(anonEntries.slice(0, MAX_ANON_TRACES).map(([k]) => k));
      for (const [k] of entries) {
        if (k.startsWith("anon:") && !keepAnon.has(k)) {
          delete traces[k];
        }
      }
    }
    fs.writeFileSync(TRACES_FILE, JSON.stringify(traces), "utf8");
  } catch {
    // Ignore read-only fallback
  }
}

export async function listAllAccessTraces(): Promise<UserAccessTrace[]> {
  if (isD1Configured()) {
    try {
      await ensureAccessLogSchemaD1();
      const res = await d1Query<Record<string, unknown>>(
        `SELECT actor_key, actor_email, actor_name, last_ip, last_url, last_method, last_status, last_user_agent, hit_count, alert_count, updated_at
         FROM user_access_traces
         ORDER BY updated_at DESC
         LIMIT 500`
      );
      return (res.results || []).map((r) => ({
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
      }));
    } catch {
      return [];
    }
  }

  return Object.values(readAccessTracesFromDisk()).sort((a, b) =>
    (b.updatedAt || "").localeCompare(a.updatedAt || "")
  );
}

export async function clearAccessTracesByMode(
  mode: "all" | "older_than" | "user" | "anon",
  targetKeyOrEmail?: string,
  cutoffIso?: string
): Promise<void> {
  if (isD1Configured()) {
    await ensureAccessLogSchemaD1();
    if (mode === "all") {
      await d1Query("DELETE FROM user_access_traces");
    } else if (mode === "anon") {
      await d1Query("DELETE FROM user_access_traces WHERE actor_key LIKE 'anon:%'");
    } else if (mode === "older_than" && cutoffIso) {
      await d1Query("DELETE FROM user_access_traces WHERE updated_at < ?", [cutoffIso]);
    } else if (mode === "user" && targetKeyOrEmail && !cutoffIso) {
      await d1Query(
        "DELETE FROM user_access_traces WHERE LOWER(actor_key) = ? OR LOWER(actor_email) = ?",
        [targetKeyOrEmail.toLowerCase(), targetKeyOrEmail.toLowerCase()]
      );
    }
    return;
  }

  const traces = readAccessTracesFromDisk();
  if (mode === "all") {
    writeAccessTracesToDisk({});
    return;
  }
  const next: Record<string, UserAccessTrace> = {};
  const targetLower = String(targetKeyOrEmail || "").trim().toLowerCase();
  for (const [k, v] of Object.entries(traces)) {
    if (mode === "anon" && k.startsWith("anon:")) continue;
    if (mode === "older_than" && cutoffIso && (v.updatedAt || "") < cutoffIso) {
      continue;
    }
    if (
      mode === "user" &&
      !cutoffIso &&
      (k.toLowerCase() === targetLower || v.actorEmail.toLowerCase() === targetLower)
    ) {
      continue;
    }
    next[k] = v;
  }
  writeAccessTracesToDisk(next);
}

async function upsertUserAccessTrace(trace: {
  actorKey: string;
  actorEmail: string;
  actorName: string;
  ip: string;
  url: string;
  method: string;
  statusCode: number;
  userAgent: string;
  isAlert: boolean;
  nowIso: string;
  minIntervalMs?: number;
}): Promise<void> {
  const minIntervalMs = trace.minIntervalMs ?? 0;

  if (isD1Configured()) {
    const throttleKey = `trace:d1:${trace.actorKey}:${trace.ip}:${trace.url}:${trace.method}:${trace.statusCode}`;
    if (minIntervalMs > 0 && checkThrottle(throttleKey, minIntervalMs)) {
      return;
    }
    try {
      await ensureAccessLogSchemaD1();
      await d1Query(
        `INSERT INTO user_access_traces
          (actor_key, actor_email, actor_name, last_ip, last_url, last_method, last_status, last_user_agent, hit_count, alert_count, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
         ON CONFLICT(actor_key) DO UPDATE SET
          actor_email = excluded.actor_email,
          actor_name = CASE WHEN excluded.actor_name != '' THEN excluded.actor_name ELSE user_access_traces.actor_name END,
          last_ip = excluded.last_ip,
          last_url = excluded.last_url,
          last_method = excluded.last_method,
          last_status = excluded.last_status,
          last_user_agent = CASE WHEN excluded.last_user_agent != '' THEN excluded.last_user_agent ELSE user_access_traces.last_user_agent END,
          hit_count = user_access_traces.hit_count + 1,
          alert_count = user_access_traces.alert_count + excluded.alert_count,
          updated_at = excluded.updated_at`,
        [
          trace.actorKey,
          trace.actorEmail,
          trace.actorName,
          trace.ip,
          trace.url,
          trace.method,
          trace.statusCode,
          trace.userAgent,
          trace.isAlert ? 1 : 0,
          trace.nowIso,
        ]
      );
    } catch {
      // Non-fatal
    }
    return;
  }

  const traces = readAccessTracesFromDisk();
  const prev = traces[trace.actorKey];
  if (
    minIntervalMs > 0 &&
    prev &&
    prev.lastIp === trace.ip &&
    prev.lastUrl === trace.url &&
    prev.lastMethod === trace.method &&
    prev.lastStatus === trace.statusCode &&
    !trace.isAlert
  ) {
    const prevMs = Date.parse(prev.updatedAt || "");
    if (Number.isFinite(prevMs) && Date.now() - prevMs < minIntervalMs) {
      return;
    }
  }

  traces[trace.actorKey] = {
    actorKey: trace.actorKey,
    actorEmail: trace.actorEmail,
    actorName: trace.actorName || prev?.actorName || trace.actorEmail,
    lastIp: trace.ip,
    lastUrl: trace.url,
    lastMethod: trace.method,
    lastStatus: trace.statusCode,
    lastUserAgent: trace.userAgent || prev?.lastUserAgent || "",
    hitCount: (prev?.hitCount || 0) + 1,
    alertCount: (prev?.alertCount || 0) + (trace.isAlert ? 1 : 0),
    updatedAt: trace.nowIso,
  };
  writeAccessTracesToDisk(traces);
}

export async function recordRequestTrace(opts: {
  request: Request;
  session?: VerifiedSession | null;
  action?: ActivityLogAction;
  detail?: string;
  statusCode?: number;
  urlOverride?: string;
  methodOverride?: string;
  actorEmailOverride?: string;
  actorNameOverride?: string;
  writeActivityRow?: boolean;
  throttleKey?: string;
  throttleMs?: number;
  traceMinIntervalMs?: number;
}): Promise<void> {
  try {
    const ip = getClientIpFromRequest(opts.request);
    const url = getRequestPathWithQuery(opts.request, opts.urlOverride);
    const method = (opts.methodOverride || opts.request.method || "GET")
      .trim()
      .toUpperCase();
    const userAgent = summarizeUserAgent(opts.request);
    const statusCode = Number(opts.statusCode || 200);
    const nowIso = new Date().toISOString();
    const action: ActivityLogAction =
      opts.action || (statusCode >= 400 ? "security_alert" : "api_access");
    const isAlert = action === "security_alert" || statusCode === 401 || statusCode === 403;

    const actorEmail = (
      opts.session?.email ||
      opts.actorEmailOverride ||
      ANON_ACTOR_EMAIL
    )
      .trim()
      .toLowerCase();
    const actorName =
      opts.session?.name ||
      opts.actorNameOverride ||
      (actorEmail === ANON_ACTOR_EMAIL ? `ยังไม่ล็อกอิน (${ip})` : actorEmail);
    const actorKey =
      actorEmail === ANON_ACTOR_EMAIL ? `anon:${ip}` : actorEmail;

    await upsertUserAccessTrace({
      actorKey,
      actorEmail: actorEmail === ANON_ACTOR_EMAIL ? actorKey : actorEmail,
      actorName,
      ip,
      url,
      method,
      statusCode,
      userAgent,
      isAlert,
      nowIso,
      minIntervalMs: opts.traceMinIntervalMs,
    });

    if (opts.writeActivityRow === false) return;

    const effectiveThrottleKey =
      opts.throttleKey ||
      (isAlert
        ? `log:alert:${actorKey}:${method}:${url}:${statusCode}`
        : action === "api_access"
        ? `log:api:${actorKey}:${ip}:${method}:${url}`
        : "");
    const throttleMs =
      opts.throttleMs ?? (isAlert ? 15_000 : action === "api_access" ? 180_000 : 0);

    if (effectiveThrottleKey && checkThrottle(effectiveThrottleKey, throttleMs)) {
      return;
    }

    const detail =
      opts.detail ||
      `${method} ${url} (${statusCode}) จาก IP ${ip}`;

    const logEntry: StoredActivityLog = {
      id: `req_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
      action,
      actorEmail: actorEmail === ANON_ACTOR_EMAIL ? actorKey : actorEmail,
      actorName,
      detail,
      createdAt: nowIso,
      ip,
      url,
      method,
      statusCode,
      userAgent,
    };

    if (isD1Configured()) {
      await upsertActivityLogsAndTrimD1([logEntry]);
      return;
    }

    const existing = readLogsFromDisk();
    const nextLogs = trimPerUserCap([logEntry, ...existing]);
    writeLogsToDisk(nextLogs);
  } catch {
    // Logging must never break request handling
  }
}

export async function logBlockedRequest(
  request: Request,
  statusCode: number,
  reason: string,
  session?: VerifiedSession | null
): Promise<void> {
  const ip = getClientIpFromRequest(request);
  const url = getRequestPathWithQuery(request);
  const method = (request.method || "GET").toUpperCase();
  await recordRequestTrace({
    request,
    session,
    action: "security_alert",
    statusCode,
    detail: `ถูกบล็อก HTTP ${statusCode} ที่ ${method} ${url} — ${reason} (IP ${ip})`,
    writeActivityRow: true,
    throttleMs: 15_000,
  });
}
