import crypto from "node:crypto";

export const SESSION_COOKIE_NAME = "puffytrip_auth_sig";
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30;
export const ADMIN_EMAILS = ["kingofgun0058@gmail.com"];

export interface VerifiedSession {
  uid: string;
  email: string;
  name: string;
  exp: number;
}

function getSigningSecret(): string {
  return (
    process.env.TOKEN_ENCRYPTION_KEY ||
    process.env.GOOGLE_CLIENT_SECRET ||
    "puffytrip-local-dev-secret-key-2026"
  );
}

export function signSessionToken(payload: VerifiedSession): string {
  const bodyB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(bodyB64)
    .digest("base64url");
  return `${bodyB64}.${sig}`;
}

export function verifySessionToken(token?: string | null): VerifiedSession | null {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 2) return null;
    const [bodyB64, sigB64] = parts;
    if (!bodyB64 || !sigB64) return null;
    const expected = crypto
      .createHmac("sha256", getSigningSecret())
      .update(bodyB64)
      .digest("base64url");
    const a = Buffer.from(sigB64, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const payload = JSON.parse(
      Buffer.from(bodyB64, "base64url").toString("utf8")
    ) as Partial<VerifiedSession>;
    if (!payload?.uid || !payload?.email || !payload?.exp) return null;
    if (Date.now() > Number(payload.exp)) return null;
    return {
      uid: String(payload.uid),
      email: String(payload.email).trim().toLowerCase(),
      name: String(payload.name || payload.email),
      exp: Number(payload.exp),
    };
  } catch {
    return null;
  }
}

export function parseCookiesHeader(cookieHeader: string | null): Record<string, string> {
  const map: Record<string, string> = {};
  for (const part of String(cookieHeader || "").split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) map[k] = decodeURIComponent(v);
  }
  return map;
}

export function getVerifiedSessionFromRequest(request: Request): VerifiedSession | null {
  const cookies = parseCookiesHeader(request.headers.get("Cookie"));
  return verifySessionToken(cookies[SESSION_COOKIE_NAME]);
}
