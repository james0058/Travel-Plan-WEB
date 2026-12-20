const ALLOWED_ORIGINS = new Set([
  "https://trip.saithanp.online",
  "http://localhost:3200",
  "http://127.0.0.1:3200",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

function getCorsHeaders(request) {
  const origin = request?.headers?.get("Origin") || "";
  const headers = {
    "Access-Control-Allow-Methods": "GET, PUT, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    Vary: "Origin",
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Credentials"] = "true";
  }
  return headers;
}

function withCorsHeaders(response, request) {
  const headers = new Headers(response.headers);
  const cors = getCorsHeaders(request);
  headers.delete("Access-Control-Allow-Origin");
  for (const [k, v] of Object.entries(cors)) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

const CHUNK_CHAR_LIMIT = 700000;
const MAX_LOGS_PER_USER = 1000;
const ADMIN_EMAILS = ["kingofgun0058@gmail.com"];
const SESSION_COOKIE_NAME = "puffytrip_auth_sig";
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30;
const MAX_MEDIA_BASE64_CHARS = 2800000;

let cachedThCatalog = null;
let cachedJpCatalog = null;
let legacyLogsMigrated = false;
let cachedStaticStats = null;
let cachedStaticStatsAt = 0;

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function toBase64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(b64u) {
  const padded = String(b64u || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(String(b64u || "").length / 4) * 4, "=");
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function getSessionHmacKey(env) {
  const secret = String(
    env.TOKEN_ENCRYPTION_KEY || env.GOOGLE_CLIENT_SECRET || ""
  ).trim();
  if (!secret) return null;
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function signSessionToken(payload, env) {
  const key = await getSessionHmacKey(env);
  if (!key) throw new Error("Missing session signing secret");
  const bodyB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sigBuf = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(bodyB64)
  );
  return `${bodyB64}.${toBase64Url(new Uint8Array(sigBuf))}`;
}

async function verifySessionToken(token, env) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 2) return null;
    const [bodyB64, sigB64] = parts;
    if (!bodyB64 || !sigB64) return null;
    const key = await getSessionHmacKey(env);
    if (!key) return null;
    const sigBytes = fromBase64Url(sigB64);
    const ok = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes,
      new TextEncoder().encode(bodyB64)
    );
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(bodyB64)));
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

function parseCookies(request) {
  const raw = request.headers.get("Cookie") || "";
  const map = {};
  for (const part of raw.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) map[k] = decodeURIComponent(v);
  }
  return map;
}

async function getVerifiedSession(request, env) {
  const cookies = parseCookies(request);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;
  return verifySessionToken(token, env);
}

function appendSessionCookies(headers, token, request, clear = false) {
  const isHttps = new URL(request.url).protocol === "https:";
  const secureFlag = isHttps ? "Secure; " : "";
  const maxAge = clear ? 0 : SESSION_MAX_AGE_SEC;
  headers.append(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(clear ? "" : token)}; Path=/; HttpOnly; SameSite=Lax; ${secureFlag}Max-Age=${maxAge}`
  );
  headers.append(
    "Set-Cookie",
    `puffytrip_session=${clear ? "" : "true"}; Path=/; SameSite=Lax; ${secureFlag}Max-Age=${maxAge}`
  );
}

function isPrivateOrBlockedHost(hostname) {
  const h = String(hostname || "").trim().toLowerCase();
  if (!h) return true;
  if (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h === "::1" ||
    h.startsWith("[::1]") ||
    h.startsWith("fc") ||
    h.startsWith("fd") ||
    h.startsWith("fe80")
  ) {
    return true;
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
    const parts = h.split(".").map(Number);
    if (
      parts[0] === 10 ||
      parts[0] === 127 ||
      parts[0] === 0 ||
      (parts[0] === 169 && parts[1] === 254) ||
      (parts[0] === 192 && parts[1] === 168) ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31)
    ) {
      return true;
    }
  }
  return false;
}

function isAllowedExternalUrl(rawUrl, kind) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    if (isPrivateOrBlockedHost(h)) return false;
    if (kind === "map") {
      return (
        h === "google.com" ||
        h.endsWith(".google.com") ||
        h.endsWith(".google.co.th") ||
        h.endsWith(".google.co.jp") ||
        h === "goo.gl" ||
        h === "maps.app.goo.gl" ||
        h === "g.page" ||
        h === "openstreetmap.org" ||
        h.endsWith(".openstreetmap.org")
      );
    }
    if (kind === "image") {
      return (
        h.endsWith(".googleusercontent.com") ||
        h.endsWith(".gstatic.com") ||
        h.endsWith(".ggpht.com") ||
        h === "maps.googleapis.com" ||
        h === "www.google.com" ||
        h === "upload.wikimedia.org" ||
        h.endsWith(".mm.bing.net") ||
        h.endsWith(".bing.com")
      );
    }
    return false;
  } catch {
    return false;
  }
}

function detectMimeFromPath(pathname) {
  const lower = pathname.toLowerCase();
  if (lower.endsWith(".html")) return "text/html; charset=utf-8";
  if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript; charset=utf-8";
  if (lower.endsWith(".css")) return "text/css; charset=utf-8";
  if (lower.endsWith(".json")) return "application/json; charset=utf-8";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".woff2")) return "font/woff2";
  if (lower.endsWith(".ico")) return "image/x-icon";
  if (lower.endsWith(".txt")) return "text/plain; charset=utf-8";
  return "application/octet-stream";
}

function base64ToUint8Array(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getCatalogs(env) {
  if (!cachedThCatalog && env.DB) {
    const row = await env.DB.prepare("SELECT data_b64 FROM static_assets WHERE path = ?")
      .bind("/__catalogs/th.json")
      .first();
    if (row?.data_b64) {
      const txt = new TextDecoder().decode(base64ToUint8Array(row.data_b64));
      cachedThCatalog = JSON.parse(txt);
    }
  }
  if (!cachedJpCatalog && env.DB) {
    const row = await env.DB.prepare("SELECT data_b64 FROM static_assets WHERE path = ?")
      .bind("/__catalogs/jp.json")
      .first();
    if (row?.data_b64) {
      const txt = new TextDecoder().decode(base64ToUint8Array(row.data_b64));
      cachedJpCatalog = JSON.parse(txt);
    }
  }
  return {
    thCatalog: cachedThCatalog || { provinces: [], districts: [] },
    jpCatalog: cachedJpCatalog || { prefectures: [], districts: [] },
  };
}

function distSq(lat1, lon1, lat2, lon2) {
  const dLat = lat1 - lat2;
  const dLon = lon1 - lon2;
  return dLat * dLat + dLon * dLon;
}

function findNearestThDistrict(thCatalog, lat, lng) {
  if (!thCatalog.districts.length) return null;
  let bestDist = thCatalog.districts[0];
  let bestScore = Infinity;
  for (const d of thCatalog.districts) {
    const s = distSq(lat, lng, d.lat, d.lon);
    if (s < bestScore) {
      bestScore = s;
      bestDist = d;
    }
  }
  const province =
    thCatalog.provinces.find((p) => p.code === bestDist.proCode) ||
    thCatalog.provinces[0];
  return { province, district: bestDist };
}

function matchThProvinceByName(thCatalog, name) {
  const normalized = String(name || "")
    .replace(/จังหวัด|จ\.|Province|Changwat/gi, "")
    .trim()
    .toLowerCase();
  if (!normalized) return undefined;
  if (normalized.includes("bangkok") || normalized.includes("กรุงเทพ")) {
    return thCatalog.provinces.find((p) => p.code === "10");
  }
  return thCatalog.provinces.find(
    (p) =>
      p.th.toLowerCase() === normalized ||
      p.en.toLowerCase() === normalized ||
      p.en.toLowerCase().includes(normalized) ||
      normalized.includes(p.th.toLowerCase())
  );
}

function matchJpPrefectureByName(jpCatalog, name) {
  const normalized = String(name || "")
    .replace(/都|府|県|Prefecture|Fu|Ken|To/gi, "")
    .trim()
    .toLowerCase();
  if (!normalized) return undefined;
  return jpCatalog.prefectures.find(
    (p) =>
      p.en.toLowerCase() === normalized ||
      p.ja.replace(/都|府|県/g, "") === normalized ||
      p.ja === String(name || "").trim() ||
      p.raw.toLowerCase().includes(normalized)
  );
}

function matchJpDistrictByName(jpCatalog, prefCode, name) {
  const clean = String(name || "").trim();
  if (!clean) return undefined;
  const list = jpCatalog.districts.filter((d) => d.prefCode === prefCode);
  return (
    list.find((d) => d.ja === clean) ||
    list.find((d) => clean.includes(d.ja) || d.ja.includes(clean))
  );
}

function safeDecodeText(raw) {
  let cur = String(raw || "").replace(/\+/g, " ");
  for (let i = 0; i < 3; i++) {
    if (!/%[0-9A-Fa-f]{2}/.test(cur)) break;
    try {
      const next = decodeURIComponent(cur);
      if (next === cur) break;
      cur = next;
    } catch {
      break;
    }
  }
  return cur.trim();
}

function unwrapGoogleRedirect(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.hostname.includes("google.") && u.pathname.startsWith("/sorry")) {
      const cont = u.searchParams.get("continue");
      if (cont && cont.includes("google.")) return cont;
    }
  } catch {
    // Ignore non-URL strings
  }
  return rawUrl;
}

function extractLatLngFromString(input) {
  const trimmed = unwrapGoogleRedirect(String(input || "").trim());
  const directMatch = trimmed.match(/^(-?\d{1,2}\.\d+)\s*[,\s]\s*(-?\d{1,3}\.\d+)$/);
  if (directMatch) {
    return { lat: parseFloat(directMatch[1]), lng: parseFloat(directMatch[2]) };
  }
  let suggestedName;
  const placeMatch = trimmed.match(/\/maps\/place\/([^/@?&]+)/);
  if (placeMatch) {
    suggestedName = safeDecodeText(placeMatch[1]);
  }
  const pinMatch = trimmed.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (pinMatch) {
    return {
      lat: parseFloat(pinMatch[1]),
      lng: parseFloat(pinMatch[2]),
      suggestedName,
    };
  }
  const atMatch = trimmed.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) {
    return {
      lat: parseFloat(atMatch[1]),
      lng: parseFloat(atMatch[2]),
      suggestedName,
    };
  }
  const qMatch = trimmed.match(
    /(?:q|ll|center)=(?:loc:)?(-?\d+\.\d+)(?:,|%2C|\s*\+?\s*)(-?\d+\.\d+)/i
  );
  if (qMatch) {
    return {
      lat: parseFloat(qMatch[1]),
      lng: parseFloat(qMatch[2]),
      suggestedName,
    };
  }
  return null;
}

function cleanGoogleTitle(rawTitle) {
  const text = safeDecodeText(rawTitle).replace(/\s+/g, " ").trim();
  if (!text || /^google\s*maps$/i.test(text)) return "";
  return text.split(/\s+·\s+/)[0].trim();
}

function extractOgTitle(html) {
  const m = html.match(
    /<meta[^>]+(?:property|name|itemprop)=["'](?:og:title|name)["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name|itemprop)=["'](?:og:title|name)["']/i
  );
  return cleanGoogleTitle(m?.[1] || m?.[2] || "");
}

function parseUrlInputAndHint(rawInput) {
  const urlMatch = rawInput.match(/https?:\/\/[^\s<>'"]+/i);
  if (!urlMatch) {
    return { targetInput: rawInput, pastedNameHint: "", isMapUrl: false };
  }
  const mapUrl = urlMatch[0];
  const beforeUrl = rawInput.slice(0, urlMatch.index).trim();
  const pastedNameHint =
    beforeUrl
      .split(/[\r\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)[0] || "";
  const isMapUrl =
    /^https?:\/\/([^/]*\.)?(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs|maps\.google\.|google\.[^/]+\/maps)/i.test(
      mapUrl
    );
  return {
    targetInput: mapUrl,
    pastedNameHint,
    isMapUrl,
  };
}

function extractPlaceNameFromQ(qParam) {
  const clean = safeDecodeText(qParam).replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const cut = clean.split(
    /\s+(?:\d+[/-]?\d*\s*(?:หมู่|ซ\.|ซอย|ถ\.|ถนน|ตรอก|ต\.|ตำบล|แขวง|อ\.|อำเภอ|เขต|จ\.|จังหวัด)|(?:หมู่บ้าน|ซอย|ถนน|ตรอก|ตำบล|แขวง|อำเภอ|เขต|จังหวัด)\s*|〒|\d{5}$)/
  )[0];
  return (cut || "").replace(/[,\s-]+$/, "").trim();
}

function parseEmbedCoords(html) {
  const camMatch = html.match(
    /\[\[\[\d+(?:\.\d+)?,(-?\d{1,3}\.\d{4,}),(-?\d{1,2}\.\d{4,})\],\[0,0,0\]/
  );
  if (camMatch) {
    const lng = parseFloat(camMatch[1]);
    const lat = parseFloat(camMatch[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat, lng };
    }
  }
  const e7Match = html.match(/,null,\[(-?\d{8,10}),(-?\d{8,11})\],null,/);
  if (e7Match) {
    const lat = parseInt(e7Match[1], 10) / 1e7;
    const lng = parseInt(e7Match[2], 10) / 1e7;
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat, lng };
    }
  }
  return null;
}

async function resolveCoordsByQueryFallback(resolvedUrl, ogTitle, pastedNameHint) {
  let qParam = "";
  let ftidParam = "";
  let cidParam = "";
  try {
    const u = new URL(resolvedUrl);
    qParam = (u.searchParams.get("q") || u.searchParams.get("query") || "").trim();
    ftidParam = (u.searchParams.get("ftid") || "").trim();
    cidParam = (u.searchParams.get("cid") || "").trim();
    if (!cidParam && ftidParam) {
      const ftidMatch = ftidParam.match(/:0x([0-9a-f]+)/i);
      if (ftidMatch) {
        cidParam = BigInt(`0x${ftidMatch[1]}`).toString();
      }
    }
    if (!qParam && cidParam) qParam = cidParam;
  } catch {
    // Non-URL input
  }

  const qPlaceName = extractPlaceNameFromQ(qParam);
  const preferredName = ogTitle || qPlaceName || pastedNameHint || undefined;

  const embedTargets = [];
  if (cidParam) {
    embedTargets.push(`https://maps.google.com/maps?cid=${encodeURIComponent(cidParam)}&output=embed&hl=th`);
  }
  if (qParam) {
    embedTargets.push(`https://maps.google.com/maps?q=${encodeURIComponent(qParam)}&output=embed&hl=th`);
  }
  for (const embedUrl of embedTargets) {
    try {
      const embedRes = await fetch(embedUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept-Language": "th,en;q=0.9",
          Cookie: "SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg; CONSENT=YES+cb",
        },
      });
      if (embedRes.ok) {
        const embedHtml = await embedRes.text();
        const coords = parseEmbedCoords(embedHtml);
        if (coords) {
          return { ...coords, suggestedName: preferredName };
        }
      }
    } catch {
      // Fall through to tbm=map / Nominatim
    }
  }

  const candidateQueries = Array.from(
    new Set(
      [
        qParam,
        ogTitle && qParam && ogTitle !== qParam ? `${ogTitle} ${qParam.slice(-12)}` : "",
        qPlaceName,
        ogTitle,
        pastedNameHint,
      ]
        .map((s) => s.trim())
        .filter((s) => s.length >= 2)
    )
  );

  for (const queryText of candidateQueries) {
    try {
      const tbmUrl = `https://www.google.com/search?tbm=map&hl=th&q=${encodeURIComponent(queryText)}`;
      const res = await fetch(tbmUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept-Language": "th,en;q=0.9",
          Cookie: "SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg; CONSENT=YES+cb",
        },
      });
      if (res.ok) {
        const body = await res.text();
        if (ftidParam) {
          const escapedFtid = ftidParam.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          const exactNearFtid = body.match(
            new RegExp(
              `\\[null,null,(-?\\d{1,2}\\.\\d{4,}),(-?\\d{1,3}\\.\\d{4,})\\][\\s\\S]{0,60}?${escapedFtid}"(?:,"([^"]+)")?`
            )
          );
          if (exactNearFtid) {
            return {
              lat: parseFloat(exactNearFtid[1]),
              lng: parseFloat(exactNearFtid[2]),
              suggestedName: exactNearFtid[3] || preferredName,
            };
          }
        }
        const firstCoord = body.match(
          /\[null,null,(-?\d{1,2}\.\d{4,}),(-?\d{1,3}\.\d{4,})\](?:,"0x[0-9a-f]+:0x[0-9a-f]+","([^"]+)")?/i
        );
        if (firstCoord) {
          return {
            lat: parseFloat(firstCoord[1]),
            lng: parseFloat(firstCoord[2]),
            suggestedName: firstCoord[3] || preferredName,
          };
        }
      }
    } catch {
      // Try next fallback
    }
  }

  const adminMatch = qParam.match(/(ตำบล|แขวง|อำเภอ|เขต|จังหวัด)[^\n]+/);
  const nomCandidates = Array.from(
    new Set(
      [ogTitle, qPlaceName, qParam, adminMatch?.[0] || ""]
        .map((s) => s.trim())
        .filter((s) => s.length >= 2)
    )
  );
  for (const nq of nomCandidates) {
    try {
      const nomRes = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(nq)}`,
        { headers: { "User-Agent": "PuffyTripPlanner/1.0" } }
      );
      if (nomRes.ok) {
        const items = await nomRes.json();
        if (items[0]?.lat && items[0]?.lon) {
          return {
            lat: parseFloat(items[0].lat),
            lng: parseFloat(items[0].lon),
            suggestedName: preferredName,
          };
        }
      }
    } catch {
      // Ignore
    }
  }

  return null;
}

function uint8ArrayToBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function normalizePhotoUrl(raw) {
  const cleaned = String(raw || "").replace(/&amp;/g, "&").trim();
  if (!cleaned || cleaned.includes("default-user")) return "";
  if (/googleusercontent\.com|ggpht\.com/i.test(cleaned)) {
    return /=w\d+-h\d+[^=]*$/.test(cleaned)
      ? cleaned.replace(/=w\d+-h\d+[^=]*$/, "=w256-h256-p-k-no")
      : `${cleaned}=w256-h256-p-k-no`;
  }
  return cleaned;
}

function extractOgImageUrl(html) {
  const m = html.match(
    /<meta[^>]+(?:property|name|itemprop)=["'](?:og:image|twitter:image|image)["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name|itemprop)=["'](?:og:image|twitter:image|image)["']/i
  );
  let raw = m?.[1] || m?.[2] || "";
  if (!raw || raw.includes("default-user")) {
    const lhMatch = html.match(
      /https?:\/\/lh[35]\.googleusercontent\.com\/(?:p|gps-cs-s|grass-cs|gps-proxy)\/[A-Za-z0-9_=-]+/
    );
    raw = lhMatch ? lhMatch[0] : "";
  }
  return normalizePhotoUrl(raw);
}

async function fetchMicrolinkImageUrl(targetUrl) {
  if (!isAllowedExternalUrl(targetUrl, "map")) return "";
  try {
    const res = await fetch(
      `https://api.microlink.io/?url=${encodeURIComponent(targetUrl)}`,
      { headers: { Accept: "application/json" } }
    );
    if (!res.ok) return "";
    const json = await res.json();
    const candidate = normalizePhotoUrl(json?.data?.image?.url || "");
    return isAllowedExternalUrl(candidate, "image") ? candidate : "";
  } catch {
    return "";
  }
}

async function fetchImageAsDataUrl(imageUrl) {
  if (!imageUrl || !isAllowedExternalUrl(imageUrl, "image")) return undefined;
  try {
    const res = await fetch(imageUrl, {
      headers: {
        "User-Agent": "WhatsApp/2.23.20.0",
        Accept: "image/*,*/*;q=0.8",
      },
    });
    if (!res.ok) return undefined;
    const contentType = res.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) return undefined;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > 800000) return undefined;
    return `data:${contentType};base64,${uint8ArrayToBase64(bytes)}`;
  } catch {
    return undefined;
  }
}

async function fetchWithBotRedirects(startUrl, userAgent) {
  if (!isAllowedExternalUrl(startUrl, "map")) {
    throw new Error("URL ไม่อยู่ในรายการโดเมนแผนที่ที่อนุญาต");
  }
  let current = startUrl;
  const headers = {
    "User-Agent": userAgent,
    "Accept-Language": "th,en;q=0.9",
    Cookie: "SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg; CONSENT=YES+cb",
  };
  for (let hop = 0; hop < 6; hop++) {
    if (!isAllowedExternalUrl(current, "map")) {
      return { finalUrl: current, html: "" };
    }
    const res = await fetch(current, { method: "GET", redirect: "manual", headers });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) break;
      const nextUrl = new URL(loc, current).toString();
      if (!isAllowedExternalUrl(nextUrl, "map")) break;
      current = nextUrl;
      continue;
    }
    const html = await res.text();
    return { finalUrl: res.url || current, html };
  }
  const finalRes = await fetch(current, { method: "GET", redirect: "follow", headers });
  return { finalUrl: finalRes.url || current, html: await finalRes.text() };
}

async function expandMapUrlWithMeta(url) {
  try {
    let { finalUrl, html } = await fetchWithBotRedirects(url, "WhatsApp/2.23.20.0");
    let ogImageUrl = extractOgImageUrl(html);
    let ogTitle = extractOgTitle(html);
    if (!ogImageUrl || !ogTitle) {
      const retry = await fetchWithBotRedirects(finalUrl || url, "facebookexternalhit/1.1");
      if (retry.finalUrl && !retry.finalUrl.includes("/sorry")) {
        finalUrl = retry.finalUrl;
      }
      if (!ogImageUrl) ogImageUrl = extractOgImageUrl(retry.html);
      if (!ogTitle) ogTitle = extractOgTitle(retry.html);
      if (!ogImageUrl) {
        const ogMatch = html.match(/https:\/\/www\.google\.com\/maps[^"'\s<>]+/);
        if (ogMatch && !finalUrl.includes("/maps/place/")) {
          finalUrl = ogMatch[0];
        }
        ogImageUrl =
          (await fetchMicrolinkImageUrl(url)) ||
          (finalUrl && finalUrl !== url ? await fetchMicrolinkImageUrl(finalUrl) : "");
      }
    }
    return {
      resolvedUrl: unwrapGoogleRedirect(finalUrl || url),
      ogImageUrl,
      ogTitle,
    };
  } catch {
    return { resolvedUrl: url, ogImageUrl: "", ogTitle: "" };
  }
}

function decodeJsonEscapes(raw) {
  return String(raw || "")
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    )
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, "\\");
}

function cleanPlaceNameChars(raw) {
  return String(raw || "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function stripLeadingPlusCode(raw) {
  return String(raw || "")
    .replace(/^[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,4}\s+/i, "")
    .trim();
}

function splitPlaceTitleAndAddress(rawTitle) {
  const full = stripLeadingPlusCode(
    cleanPlaceNameChars(safeDecodeText(decodeJsonEscapes(rawTitle)))
  );
  if (!full) return { name: "", address: "" };
  const sepRegex =
    /\s+(?:\d+\/\d+(?:-\d+)?\s*(?=หมู่|ซ\.|ซอย|ถ\.|ถนน|ตรอก|ต\.|ตำบล|แขวง|อ\.|อำเภอ|เขต|จ\.|จังหวัด|$)|\d+\s+(?=หมู่|ซ\.|ซอย|ถ\.|ถนน|ตรอก|ต\.|ตำบล|แขวง|อ\.|อำเภอ|เขต|จ\.|จังหวัด)|(?:หมู่บ้าน|หมู่ที่|หมู่\s+\d|ซอย|ซ\.|ถนน|ถ\.|ตรอก|ตำบล|ต\.|แขวง|อำเภอ|อ\.|เขต|จังหวัด|จ\.))|,\s*\d+|,\s*(?:Thailand|ประเทศไทย|Japan|日本)/i;
  const match = full.match(sepRegex);
  if (match && match.index && match.index >= 2) {
    return {
      name: full.slice(0, match.index).replace(/[,\s-]+$/, "").trim(),
      address: full.slice(match.index).replace(/^,\s*/, "").trim(),
    };
  }
  return { name: full, address: "" };
}

function mapRawCategoryToPlaceCategory(rawCat) {
  const s = String(rawCat || "").toLowerCase();
  if (!s) return undefined;
  if (/cafe|coffee|bakery|dessert|bubble_tea|tea_house|คาเฟ่|กาแฟ|เบเกอรี่/.test(s)) {
    return "cafe";
  }
  if (/hotel|resort|hostel|lodging|guest_house|ryokan|villa|ที่พัก|โรงแรม|รีสอร์ท/.test(s)) {
    return "stay";
  }
  if (/restaurant|food|noodle|bar|izakaya|ramen|sushi|ร้านอาหาร|อาหาร|ราเมง/.test(s)) {
    return "food";
  }
  if (/waterfall|park|mountain|beach|national_park|camp|campground|garden|nature|น้ำตก|อุทยาน|ภูเขา|ทะเล|สวน/.test(s)) {
    return "nature";
  }
  if (/temple|shrine|buddhist|museum|historic|วัด|ศาลเจ้า|พิพิธภัณฑ์/.test(s)) {
    return "culture";
  }
  if (/mall|shop|market|store|department_store|ช้อป|ตลาด|ห้าง/.test(s)) {
    return "shopping";
  }
  if (/station|airport|ferry|bus|train|สถานี|สนามบิน/.test(s)) {
    return "transport";
  }
  if (/viewpoint|scenic|observation|photo|tourist_attraction|จุดชมวิว|ถ่ายรูป/.test(s)) {
    return "photo";
  }
  if (/theme_park|zoo|aquarium|spa|onsen|amusement|สวนสนุก|กิจกรรม/.test(s)) {
    return "activity";
  }
  return undefined;
}

function buildOfficialMapsUrl({ name, lat, lng, placeId, cid }) {
  if (placeId) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${encodeURIComponent(placeId)}`;
  }
  if (cid) {
    return `https://maps.google.com/?cid=${encodeURIComponent(cid)}`;
  }
  if (name && String(name).trim().length >= 2) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(String(name).trim())}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

function buildBingThumbFallback(name, address) {
  const cleanName = stripLeadingPlusCode(cleanPlaceNameChars(name))
    .replace(/\s+\d+$/, "")
    .trim();
  const provHint =
    String(address || "").match(
      /(จังหวัด[^\s,]+|นครราชสีมา|เชียงใหม่|กรุงเทพ[^\s,]*|Tokyo|Kyoto|Osaka)/
    )?.[1] || "";
  const q = [cleanName, provHint].filter(Boolean).join(" ").trim();
  if (!q) return "";
  return `https://tse2.mm.bing.net/th?q=${encodeURIComponent(q)}&w=240&h=240&c=7&rs=1&p=0`;
}

function parseEmbedPlaceDetails(html, fallbackCid, fallbackNameHint) {
  const camMatch = html.match(
    /\[\[\[\d+(?:\.\d+)?,(-?\d{1,3}\.\d{4,}),(-?\d{1,2}\.\d{4,})\],\[0,0,0\]/
  );
  const e7Match = html.match(/,null,\[(-?\d{8,10}),(-?\d{8,11})\],null,/);
  const lat = camMatch
    ? parseFloat(camMatch[2])
    : e7Match
      ? parseInt(e7Match[1], 10) / 1e7
      : NaN;
  const lng = camMatch
    ? parseFloat(camMatch[1])
    : e7Match
      ? parseInt(e7Match[2], 10) / 1e7
      : NaN;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return null;
  }
  const titleMatch = html.match(/\["0x[0-9a-f]+:0x[0-9a-f]+","([^"]+)"/i);
  const chijMatch = html.match(/"(ChIJ[A-Za-z0-9_-]{15,})"/);
  const gcidMatch = html.match(/"gcid:([^"]+)"/i);
  const cidMatch = html.match(/\[\["\d+","(\d+)"\]/);
  const cid = cidMatch?.[1] || fallbackCid || "";
  const placeId = chijMatch?.[1] || undefined;
  const rawTitle = titleMatch?.[1] || "";
  if (!rawTitle) return null;
  const parsed = splitPlaceTitleAndAddress(rawTitle);
  let cleanName = parsed.name || rawTitle;
  let cleanAddress = parsed.address;
  if (/^(?:ญี่ปุ่น|Japan|ไทย|Thailand)\s*[〒\d]/i.test(cleanName) && fallbackNameHint) {
    cleanAddress = cleanName;
    cleanName = fallbackNameHint;
  }
  const gcid = gcidMatch?.[1] || "";
  const provHintMatch = html.match(
    /\["0x[0-9a-f]+:0x[0-9a-f]+","[^"]+",\[[-\d.,]+\],"\d+"\],"[^"]+",\["([^"]+)"\]/i
  );
  const extraAddr =
    !cleanAddress && provHintMatch?.[1] ? decodeJsonEscapes(provHintMatch[1]) : "";
  return {
    id: placeId || cid || `${lat.toFixed(5)},${lng.toFixed(5)}`,
    name: cleanName,
    address: cleanAddress || extraAddr,
    lat,
    lng,
    cid: cid || undefined,
    placeId,
    category: mapRawCategoryToPlaceCategory(gcid),
    mapsUrl: buildOfficialMapsUrl({ name: cleanName, lat, lng, placeId, cid }),
    source: "google",
  };
}

function extractEmbedCidList(html) {
  const cids = Array.from(
    html.matchAll(/\[\["\d+","(\d+)"\],"[^"]+",null,\[\d+,\d+\][^\]]*"gcid:[^"]+"/g)
  ).map((m) => m[1]);
  return Array.from(new Set(cids));
}

async function fetchGooglePlacePhotoUrl(mapsUrl) {
  if (!mapsUrl) return "";
  try {
    const res = await fetch(mapsUrl, {
      redirect: "follow",
      headers: {
        "User-Agent": "WhatsApp/2.23.20.0",
        "Accept-Language": "th,en;q=0.9",
      },
    });
    if (res.ok) {
      const html = await res.text();
      const photo = extractOgImageUrl(html);
      if (photo && !photo.includes("staticmap")) return photo;
    }
  } catch {
    // Fallback to Microlink
  }
  const ml = await fetchMicrolinkImageUrl(mapsUrl);
  return ml && !ml.includes("staticmap") ? ml : "";
}

async function fetchWikiBatchImages(lang, titles) {
  const out = new Map();
  if (!titles || titles.length === 0) return out;
  try {
    const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&redirects=1&titles=${encodeURIComponent(titles.join("|"))}&prop=pageimages&piprop=thumbnail&pithumbsize=240`;
    const res = await fetch(url, { headers: { "User-Agent": "PuffyTripPlanner/1.0" } });
    if (!res.ok) return out;
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    const byTitle = new Map();
    for (const p of pages) {
      if (p.title && p.thumbnail?.source) byTitle.set(p.title, p.thumbnail.source);
    }
    const redirectMap = new Map();
    for (const r of data?.query?.redirects || []) redirectMap.set(r.from, r.to);
    const normMap = new Map();
    for (const n of data?.query?.normalized || []) normMap.set(n.from, n.to);
    for (const rawTitle of titles) {
      const normalized = normMap.get(rawTitle) || rawTitle;
      const finalTitle = redirectMap.get(normalized) || normalized;
      const thumb = byTitle.get(finalTitle) || byTitle.get(normalized) || byTitle.get(rawTitle);
      if (thumb) out.set(`${lang}:${rawTitle}`, thumb);
    }
  } catch {
    // Ignore
  }
  return out;
}

async function fetchWikiGeoThumb(lat, lng) {
  for (const lang of ["th", "en"]) {
    try {
      const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&generator=geosearch&ggscoord=${lat}|${lng}&ggsradius=700&ggslimit=1&prop=pageimages&piprop=thumbnail&pithumbsize=240`;
      const res = await fetch(url, { headers: { "User-Agent": "PuffyTripPlanner/1.0" } });
      if (!res.ok) continue;
      const json = await res.json();
      const first = Object.values(json?.query?.pages || {})[0];
      if (first?.thumbnail?.source) return first.thumbnail.source;
    } catch {
      // Try next lang
    }
  }
  return "";
}

async function handleSearchPlaces(request) {
  const body = await request.json().catch(() => ({}));
  const query = cleanPlaceNameChars(body.query || "");
  if (query.length < 2) {
    return jsonResponse(
      { error: "กรุณาพิมพ์ชื่อสถานที่อย่างน้อย 2 ตัวอักษร", results: [] },
      400
    );
  }

  const results = [];
  const seenKeys = new Set();
  const pushCandidate = (item) => {
    if (!item || !item.name) return;
    const cleanName = cleanPlaceNameChars(item.name);
    if (!cleanName) return;
    const key = `${cleanName.toLowerCase()}@${item.lat.toFixed(2)},${item.lng.toFixed(2)}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    results.push({ ...item, name: cleanName });
  };

  // Layer 1: Google Maps Embed query (returns 1 spotlit place OR up to 20 real CIDs)
  try {
    const embRes = await fetch(
      `https://maps.google.com/maps?q=${encodeURIComponent(query)}&output=embed&hl=th`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept-Language": "th,en;q=0.9",
        },
      }
    );
    if (embRes.ok) {
      const embHtml = await embRes.text();
      const single = parseEmbedPlaceDetails(embHtml, undefined, query);
      if (single) pushCandidate(single);

      const multiCids = extractEmbedCidList(embHtml).slice(0, 6);
      if (multiCids.length > 0 && results.length < 5) {
        const resolvedMulti = await Promise.all(
          multiCids.map(async (cidDec) => {
            try {
              const er = await fetch(
                `https://maps.google.com/maps?cid=${cidDec}&output=embed&hl=th`,
                {
                  headers: {
                    "User-Agent":
                      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                    "Accept-Language": "th,en;q=0.9",
                  },
                }
              );
              if (!er.ok) return null;
              return parseEmbedPlaceDetails(await er.text(), cidDec);
            } catch {
              return null;
            }
          })
        );
        for (const item of resolvedMulti) pushCandidate(item);
      }
    }
  } catch {
    // Fall through to Wikipedia / OSM
  }

  if (results.length < 3) {
    const hasThaiChars = /[\u0E00-\u0E7F]/.test(query);
    const [wikiLandmarks, photonList, nomList] = await Promise.all([
      fetch(
        `https://th.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=4&prop=coordinates|pageimages|description&piprop=thumbnail&pithumbsize=240`,
        { headers: { "User-Agent": "PuffyTripPlanner/1.0" } }
      )
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(`https://photon.komoot.io/api/?limit=5&q=${encodeURIComponent(query)}`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=1&extratags=1&accept-language=th,ja,en&q=${encodeURIComponent(query)}`,
        { headers: { "User-Agent": "PuffyTripPlanner/1.0" } }
      )
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]);

    const wikiPages = Object.values(wikiLandmarks?.query?.pages || {});
    for (const wp of wikiPages) {
      if (results.length >= 6) break;
      const coord = wp.coordinates?.[0];
      if (!wp.title || !coord) continue;
      const inSea =
        coord.lat >= 5 && coord.lat <= 22 && coord.lon >= 96 && coord.lon <= 107;
      if (hasThaiChars && !inSea) continue;
      pushCandidate({
        id: `wiki_${wp.pageid || wp.title}`,
        name: wp.title,
        address: wp.description || "สถานที่บน Wikipedia",
        lat: coord.lat,
        lng: coord.lon,
        category: mapRawCategoryToPlaceCategory(`${wp.title} ${wp.description || ""}`),
        photoUrl: wp.thumbnail?.source,
        mapsUrl: buildOfficialMapsUrl({ name: wp.title, lat: coord.lat, lng: coord.lon }),
        source: "osm",
      });
    }

    if (photonList?.features && Array.isArray(photonList.features)) {
      for (const f of photonList.features) {
        if (results.length >= 7) break;
        const p = f.properties || {};
        const coords = f.geometry?.coordinates;
        if (!p.name || !Array.isArray(coords) || coords.length < 2) continue;
        const lng = Number(coords[0]);
        const lat = Number(coords[1]);
        const addrParts = [p.district || p.city, p.state, p.country].filter(Boolean);
        pushCandidate({
          id: `ph_${p.osm_id || `${lat},${lng}`}`,
          name: String(p.name),
          address: addrParts.join(", "),
          lat,
          lng,
          category: mapRawCategoryToPlaceCategory(String(p.osm_value || p.osm_key || "")),
          mapsUrl: buildOfficialMapsUrl({ name: String(p.name), lat, lng }),
          source: "osm",
        });
      }
    }

    if (Array.isArray(nomList)) {
      for (const n of nomList) {
        if (results.length >= 7) break;
        const lat = parseFloat(n.lat);
        const lng = parseFloat(n.lon);
        const name = String(n.name || String(n.display_name || "").split(",")[0] || "").trim();
        if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const disp = String(n.display_name || "");
        const address = disp.startsWith(name)
          ? disp.slice(name.length).replace(/^[,\s]+/, "")
          : disp;
        pushCandidate({
          id: `nom_${n.place_id || `${lat},${lng}`}`,
          name,
          address,
          lat,
          lng,
          category: mapRawCategoryToPlaceCategory(String(n.type || n.category || "")),
          wikiTag: n.extratags?.wikipedia ? String(n.extratags.wikipedia) : undefined,
          mapsUrl: buildOfficialMapsUrl({ name, lat, lng }),
          source: "osm",
        });
      }
    }
  }

  const sliced = results.slice(0, 6);

  const wikiByLang = new Map();
  for (const item of sliced) {
    if (!item.photoUrl && item.wikiTag && item.wikiTag.includes(":")) {
      const idx = item.wikiTag.indexOf(":");
      const lang = item.wikiTag.slice(0, idx);
      const title = item.wikiTag.slice(idx + 1);
      if (lang && title) {
        const arr = wikiByLang.get(lang) || [];
        arr.push(title);
        wikiByLang.set(lang, arr);
      }
    }
  }

  const wikiImageLookup = new Map();
  const wikiPromises = Array.from(wikiByLang.entries()).map(async ([lang, titles]) => {
    const m = await fetchWikiBatchImages(lang, titles);
    m.forEach((v, k) => wikiImageLookup.set(k, v));
  });

  const googlePhotoPromises = sliced
    .filter((item) => item.source === "google" && item.cid && !item.photoUrl)
    .slice(0, 4)
    .map(async (item) => {
      const url = await fetchGooglePlacePhotoUrl(`https://maps.google.com/?cid=${item.cid}`);
      if (url) item.photoUrl = url;
    });

  await Promise.all([...wikiPromises, ...googlePhotoPromises]);

  for (const item of sliced) {
    if (!item.photoUrl && item.wikiTag) {
      const found = wikiImageLookup.get(item.wikiTag);
      if (found) item.photoUrl = found;
    }
  }

  await Promise.all(
    sliced
      .filter((item) => !item.photoUrl)
      .slice(0, 4)
      .map(async (item) => {
        const thumb = await fetchWikiGeoThumb(item.lat, item.lng);
        if (thumb) item.photoUrl = thumb;
      })
  );

  return jsonResponse({
    results: sliced.map((item) => {
      const { wikiTag, cid, placeId, ...clean } = item;
      void wikiTag;
      void cid;
      void placeId;
      return {
        ...clean,
        photoUrl: clean.photoUrl || buildBingThumbFallback(clean.name, clean.address) || undefined,
      };
    }),
  });
}

async function handleResolveMapLink(request, env) {
  const body = await request.json().catch(() => ({}));
  const rawInput = String(body.input || "").trim();
  const preferredNameArg = String(body.preferredName || "").trim();
  const previewSourceUrl = String(body.previewSourceUrl || "").trim();
  const previewPhotoUrl = String(body.previewPhotoUrl || "").trim();
  if (!rawInput) {
    return jsonResponse({ error: "กรุณาวางลิงก์ Google Maps หรือพิกัด Lat, Lng" }, 400);
  }

  const { targetInput, pastedNameHint, isMapUrl } = parseUrlInputAndHint(rawInput);
  let resolvedUrl = targetInput;
  let ogImageUrl = previewPhotoUrl;
  let ogTitle = "";
  if (isMapUrl) {
    const expanded = await expandMapUrlWithMeta(targetInput);
    resolvedUrl = expanded.resolvedUrl;
    if (!ogImageUrl) ogImageUrl = expanded.ogImageUrl;
    ogTitle = expanded.ogTitle;
  } else if (previewSourceUrl && !ogImageUrl) {
    const expandedPreview = await expandMapUrlWithMeta(previewSourceUrl);
    ogImageUrl = expandedPreview.ogImageUrl;
    ogTitle = expandedPreview.ogTitle;
    resolvedUrl = previewSourceUrl;
  }

  const directCoords =
    extractLatLngFromString(resolvedUrl) ||
    extractLatLngFromString(targetInput) ||
    extractLatLngFromString(rawInput);

  const coords =
    directCoords ||
    (isMapUrl
      ? await resolveCoordsByQueryFallback(resolvedUrl, ogTitle, pastedNameHint)
      : null);

  if (!coords) {
    return jsonResponse(
      { error: "ไม่พบพิกัดในลิงก์นี้ ลองเปิดใน Google Maps แล้วคัดลอกลิงก์เต็มหรือตัวเลขพิกัด" },
      422
    );
  }

  const suggestedPhotoDataUrl = ogImageUrl ? await fetchImageAsDataUrl(ogImageUrl) : undefined;

  const { thCatalog, jpCatalog } = await getCatalogs(env);
  const { lat, lng } = coords;
  let countryCode = "OTHER";
  let countryName = "Other";
  let provinceId = "";
  let provinceName = "";
  let districtId = "";
  let districtName = "";
  let osmName = preferredNameArg || coords.suggestedName || ogTitle || pastedNameHint || "";

  try {
    const osmRes = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=th,ja,en`,
      { headers: { "User-Agent": "PuffyTripPlanner/1.0" } }
    );
    if (osmRes.ok) {
      const data = await osmRes.json();
      const addr = data.address || {};
      countryCode = (addr.country_code || "OTHER").toUpperCase();
      countryName = addr.country || countryCode;
      if (!osmName && data.name) osmName = data.name;
      if (!osmName && data.display_name) {
        osmName = String(data.display_name).split(",")[0].trim();
      }

      if (countryCode === "TH") {
        const iso = addr["ISO3166-2-lvl4"] || "";
        const isoProvCode = iso.startsWith("TH-") ? iso.slice(3) : "";
        const matchedProv =
          (isoProvCode
            ? thCatalog.provinces.find((p) => p.code === isoProvCode)
            : undefined) ||
          matchThProvinceByName(thCatalog, addr.province || addr.state || addr.city || "");
        const distCandidate =
          addr.county || addr.city_district || addr.district || addr.suburb || "";
        if (matchedProv) {
          provinceId = matchedProv.code;
          provinceName = matchedProv.th;
          const cleanDist = distCandidate.replace(/อำเภอ|เขต|อ\./g, "").trim();
          const matchedDist = thCatalog.districts.find(
            (d) =>
              d.proCode === matchedProv.code &&
              (d.th === cleanDist ||
                d.en.toLowerCase() === cleanDist.toLowerCase() ||
                cleanDist.includes(d.th))
          );
          if (matchedDist) {
            districtId = matchedDist.code;
            districtName = matchedDist.th;
          }
        }
        if (!provinceId || !districtId) {
          const nearest = findNearestThDistrict(thCatalog, lat, lng);
          if (nearest) {
            provinceId = provinceId || nearest.province.code;
            provinceName = provinceName || nearest.province.th;
            districtId = districtId || nearest.district.code;
            districtName = districtName || nearest.district.th;
          }
        }
      } else if (countryCode === "JP") {
        const iso = addr["ISO3166-2-lvl4"] || "";
        const isoPrefCode = iso.startsWith("JP-")
          ? iso.slice(3).padStart(2, "0")
          : "";
        const matchedPref =
          (isoPrefCode
            ? jpCatalog.prefectures.find((p) => p.code === isoPrefCode)
            : undefined) ||
          matchJpPrefectureByName(jpCatalog, addr.province || addr.state || addr.city || "");
        if (matchedPref) {
          provinceId = matchedPref.code;
          provinceName = `${matchedPref.en} (${matchedPref.ja})`;
          let cityCandidate =
            addr.city || addr.ward || addr.town || addr.village || addr.county || "";
          let matchedDist = matchJpDistrictByName(jpCatalog, matchedPref.code, cityCandidate);
          if (!matchedDist) {
            const jaRes = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=ja`,
              { headers: { "User-Agent": "PuffyTripPlanner/1.0" } }
            ).catch(() => null);
            if (jaRes && jaRes.ok) {
              const jaData = await jaRes.json();
              const jaAddr = jaData.address || {};
              cityCandidate =
                jaAddr.city ||
                jaAddr.ward ||
                jaAddr.town ||
                jaAddr.village ||
                jaAddr.county ||
                cityCandidate;
              matchedDist = matchJpDistrictByName(jpCatalog, matchedPref.code, cityCandidate);
            }
          }
          if (matchedDist) {
            districtId = matchedDist.code;
            districtName = matchedDist.ja;
          } else if (cityCandidate) {
            districtName = cityCandidate;
          }
        }
      } else {
        provinceName = addr.state || addr.province || addr.region || "";
        districtName = addr.city || addr.town || addr.county || "";
      }
    }
  } catch {
    // Fallback below
  }

  if (
    countryCode === "OTHER" &&
    lat >= 5.5 &&
    lat <= 20.6 &&
    lng >= 97.3 &&
    lng <= 105.7
  ) {
    countryCode = "TH";
    countryName = "Thailand";
    const nearest = findNearestThDistrict(thCatalog, lat, lng);
    if (nearest) {
      provinceId = nearest.province.code;
      provinceName = nearest.province.th;
      districtId = nearest.district.code;
      districtName = nearest.district.th;
    }
  }

  return jsonResponse({
    lat,
    lng,
    suggestedName: osmName,
    countryCode,
    countryName,
    provinceId,
    provinceName,
    districtId,
    districtName,
    resolvedUrl,
    suggestedPhotoDataUrl,
    suggestedPhotoUrl: ogImageUrl || undefined,
  });
}

async function mirrorStateTablesInD1(db, state) {
  const stmts = [];
  const seenUsers = new Map();
  const nowIso = new Date().toISOString();

  if (Array.isArray(state.members)) {
    for (const m of state.members) {
      if (m?.profile?.id) {
        seenUsers.set(m.profile.id, {
          ...m.profile,
          role: m.profile.email?.toLowerCase() === "kingofgun0058@gmail.com" ? "admin" : "user",
          status: "active",
          firstSeenAt: m.joinedAt || nowIso,
          lastLoginAt: m.joinedAt || nowIso,
          loginCount: 1,
        });
      }
    }
  }
  if (Array.isArray(state.requests)) {
    for (const r of state.requests) {
      if (r?.profile?.id && !seenUsers.has(r.profile.id)) {
        seenUsers.set(r.profile.id, {
          ...r.profile,
          role: r.profile.email?.toLowerCase() === "kingofgun0058@gmail.com" ? "admin" : "user",
          status: "active",
          firstSeenAt: r.createdAt || nowIso,
          lastLoginAt: r.createdAt || nowIso,
          loginCount: 1,
        });
      }
    }
  }
  if (Array.isArray(state.users)) {
    for (const u of state.users) {
      if (u?.id) {
        seenUsers.set(u.id, u);
      }
    }
  }

  if (seenUsers.size > 0) {
    for (const u of seenUsers.values()) {
      const email = String(u.email || "");
      const role = String(
        u.role || (email.toLowerCase() === "kingofgun0058@gmail.com" ? "admin" : "user")
      );
      stmts.push(
        db
          .prepare(
            "INSERT OR REPLACE INTO users (id, email, display_name, avatar_url, role, status, first_seen_at, last_login_at, login_count, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
          )
          .bind(
            String(u.id || ""),
            email,
            String(u.displayName || ""),
            String(u.avatarUrl || ""),
            role,
            String(u.status || "active"),
            String(u.firstSeenAt || nowIso),
            String(u.lastLoginAt || nowIso),
            Number(u.loginCount || 1),
            nowIso
          )
      );
    }
  }

  if (Array.isArray(state.trips)) {
    stmts.push(db.prepare("DELETE FROM trips"));
    for (const t of state.trips) {
      stmts.push(
        db
          .prepare(
            "INSERT INTO trips (id, title, description, start_date, end_date, cover_gif_url, invite_code, owner_id, currency, countries_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
          )
          .bind(
            String(t.id || ""),
            String(t.title || ""),
            String(t.description || ""),
            String(t.startDate || ""),
            String(t.endDate || ""),
            t.coverGifUrl ? String(t.coverGifUrl) : null,
            String(t.inviteCode || ""),
            String(t.ownerId || ""),
            String(t.currency || "THB"),
            JSON.stringify(t.countries || ["TH"]),
            String(t.createdAt || "")
          )
      );
    }
  }

  if (Array.isArray(state.members)) {
    stmts.push(db.prepare("DELETE FROM trip_members"));
    for (const m of state.members) {
      stmts.push(
        db
          .prepare(
            "INSERT INTO trip_members (id, trip_id, user_id, role, joined_at) VALUES (?, ?, ?, ?, ?)"
          )
          .bind(
            String(m.id || ""),
            String(m.tripId || ""),
            String(m.userId || ""),
            String(m.role || "member"),
            String(m.joinedAt || "")
          )
      );
    }
  }

  if (Array.isArray(state.requests)) {
    stmts.push(db.prepare("DELETE FROM trip_requests"));
    for (const r of state.requests) {
      stmts.push(
        db
          .prepare(
            "INSERT INTO trip_requests (id, trip_id, user_id, status, message, created_at) VALUES (?, ?, ?, ?, ?, ?)"
          )
          .bind(
            String(r.id || ""),
            String(r.tripId || ""),
            String(r.userId || ""),
            String(r.status || "pending"),
            r.message ? String(r.message) : "",
            String(r.createdAt || "")
          )
      );
    }
  }

  if (Array.isArray(state.invites)) {
    stmts.push(db.prepare("DELETE FROM trip_invites"));
    for (const i of state.invites) {
      stmts.push(
        db
          .prepare(
            "INSERT INTO trip_invites (id, trip_id, invited_email, invited_by, status, created_at) VALUES (?, ?, ?, ?, ?, ?)"
          )
          .bind(
            String(i.id || ""),
            String(i.tripId || ""),
            String(i.invitedEmail || ""),
            String(i.invitedBy || ""),
            String(i.status || "pending"),
            String(i.createdAt || "")
          )
      );
    }
  }

  if (Array.isArray(state.places)) {
    stmts.push(db.prepare("DELETE FROM places"));
    for (const p of state.places) {
      stmts.push(
        db
          .prepare(
            "INSERT INTO places (id, trip_id, name, category, maps_url, lat, lng, country_code, country_name, province_id, province_name, district_id, district_name, day_number, start_time, end_time, description, icon_url, custom_emoji, added_by_id, voter_ids_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
          )
          .bind(
            String(p.id || ""),
            String(p.tripId || ""),
            String(p.name || ""),
            String(p.category || "cafe"),
            String(p.mapsUrl || ""),
            Number(p.lat || 0),
            Number(p.lng || 0),
            String(p.countryCode || "TH"),
            String(p.countryName || "Thailand"),
            String(p.provinceId || ""),
            String(p.provinceName || ""),
            p.districtId ? String(p.districtId) : "",
            p.districtName ? String(p.districtName) : "",
            p.dayNumber === null || p.dayNumber === undefined ? null : Number(p.dayNumber),
            p.startTime ? String(p.startTime) : null,
            p.endTime ? String(p.endTime) : null,
            p.description ? String(p.description) : "",
            p.iconUrl ? String(p.iconUrl) : "",
            p.customEmoji ? String(p.customEmoji) : "",
            String(p.addedBy?.id || ""),
            JSON.stringify(p.voterIds || []),
            String(p.createdAt || "")
          )
      );
    }
  }

  if (Array.isArray(state.expenses)) {
    stmts.push(db.prepare("DELETE FROM trip_expenses"));
    for (const e of state.expenses) {
      stmts.push(
        db
          .prepare(
            "INSERT INTO trip_expenses (id, trip_id, title, amount, currency, paid_by, split_among_json, split_mode, split_amounts_json, settled_by_json, prompt_pay, bank_code, bank_account_number, bank_account_name, qr_code_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
          )
          .bind(
            String(e.id || ""),
            String(e.tripId || ""),
            String(e.title || ""),
            Number(e.amount || 0),
            String(e.currency || "THB"),
            String(e.paidBy || ""),
            JSON.stringify(e.splitAmong || []),
            String(e.splitMode || "equal"),
            JSON.stringify(e.splitAmounts || {}),
            JSON.stringify(e.settledBy || []),
            e.promptPay ? String(e.promptPay) : "",
            e.bankCode ? String(e.bankCode) : "",
            e.bankAccountNumber ? String(e.bankAccountNumber) : "",
            e.bankAccountName ? String(e.bankAccountName) : "",
            e.qrCodeUrl ? String(e.qrCodeUrl) : "",
            String(e.createdAt || "")
          )
      );
    }
  }

  if (Array.isArray(state.packingItems)) {
    stmts.push(db.prepare("DELETE FROM packing_items"));
    for (const pk of state.packingItems) {
      stmts.push(
        db
          .prepare(
            "INSERT INTO packing_items (id, trip_id, title, category, is_checked, assigned_to, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)"
          )
          .bind(
            String(pk.id || ""),
            String(pk.tripId || ""),
            String(pk.title || ""),
            String(pk.category || "shared"),
            pk.isChecked ? 1 : 0,
            pk.assignedTo ? String(pk.assignedTo) : null,
            String(pk.createdBy || "")
          )
      );
    }
  }

  await upsertActivityLogsAndTrimInD1(db, state.activityLogs);

  if (stmts.length > 0) {
    await db.batch(stmts);
  }
}

function normalizeActivityLogRow(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || "").trim();
  const actorEmail = String(raw.actorEmail || raw.actor_email || "")
    .trim()
    .toLowerCase();
  if (!id || !actorEmail) return null;
  return {
    id,
    action: String(raw.action || "login"),
    actorEmail,
    actorName: String(raw.actorName || raw.actor_name || actorEmail),
    detail: String(raw.detail || ""),
    createdAt: String(raw.createdAt || raw.created_at || new Date().toISOString()),
  };
}

async function upsertActivityLogsAndTrimInD1(db, logs) {
  if (!Array.isArray(logs) || logs.length === 0) return 0;
  const normalized = logs.map(normalizeActivityLogRow).filter(Boolean);
  if (normalized.length === 0) return 0;

  const touchedEmails = new Set();
  const insertStmts = [];
  for (const log of normalized) {
    touchedEmails.add(log.actorEmail);
    insertStmts.push(
      db
        .prepare(
          "INSERT OR IGNORE INTO activity_logs (id, action, actor_email, actor_name, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)"
        )
        .bind(
          log.id,
          log.action,
          log.actorEmail,
          log.actorName,
          log.detail,
          log.createdAt
        )
    );
  }

  for (let i = 0; i < insertStmts.length; i += 80) {
    await db.batch(insertStmts.slice(i, i + 80));
  }

  const trimStmts = Array.from(touchedEmails).map((email) =>
    db
      .prepare(
        `DELETE FROM activity_logs
         WHERE LOWER(actor_email) = ?
           AND id NOT IN (
             SELECT id FROM activity_logs
             WHERE LOWER(actor_email) = ?
             ORDER BY created_at DESC
             LIMIT ?
           )`
      )
      .bind(email, email, MAX_LOGS_PER_USER)
  );
  if (trimStmts.length > 0) {
    await db.batch(trimStmts);
  }
  return normalized.length;
}

async function migrateLegacyStateLogsIfNeeded(db) {
  if (legacyLogsMigrated) return;
  try {
    const row = await db
      .prepare("SELECT revision, updated_at, state_json FROM app_state WHERE id = 'main'")
      .first();
    if (!row?.state_json) {
      legacyLogsMigrated = true;
      return;
    }
    const parsed = JSON.parse(row.state_json);
    if (!parsed || !Array.isArray(parsed.activityLogs) || parsed.activityLogs.length === 0) {
      legacyLogsMigrated = true;
      return;
    }
    await upsertActivityLogsAndTrimInD1(db, parsed.activityLogs);
    const cleaned = { ...parsed };
    delete cleaned.activityLogs;
    await db
      .prepare("UPDATE app_state SET state_json = ? WHERE id = 'main'")
      .bind(JSON.stringify(cleaned))
      .run();
    legacyLogsMigrated = true;
  } catch {
    // Ignore one-time migration edge errors
  }
}

async function getActivityLogCountsInD1(db) {
  const countsRes = await db
    .prepare(
      "SELECT LOWER(actor_email) AS email, COUNT(*) AS cnt FROM activity_logs GROUP BY LOWER(actor_email)"
    )
    .all();
  const userCounts = {};
  let totalCount = 0;
  for (const r of countsRes?.results || []) {
    const email = String(r.email || "").trim().toLowerCase();
    const cnt = Number(r.cnt || 0);
    if (email) {
      userCounts[email] = cnt;
    }
    totalCount += cnt;
  }
  return { userCounts, totalCount };
}

async function serveStaticFromD1(request, env, pathname) {
  const candidates = [];
  if (pathname === "/" || pathname === "") {
    candidates.push("/index.html");
  } else if (pathname.startsWith("/join/") && !pathname.includes(".")) {
    candidates.push(`${pathname.replace(/\/$/, "")}.html`, "/join/invite.html");
  } else if (pathname.startsWith("/recap") && !pathname.includes(".")) {
    candidates.push("/recap.html", "/recap/index.html");
  } else if (!pathname.includes(".")) {
    const clean = pathname.replace(/\/$/, "");
    candidates.push(`${clean}.html`, `${clean}/index.html`);
  } else {
    candidates.push(pathname);
  }

  for (const p of candidates) {
    const row = await env.DB.prepare(
      "SELECT mime_type, data_b64 FROM static_assets WHERE path = ?"
    )
      .bind(p)
      .first();
    if (row?.data_b64) {
      const bytes = base64ToUint8Array(row.data_b64);
      const isImmutable = p.startsWith("/_next/static/") || p.startsWith("/maps/");
      return new Response(bytes, {
        status: 200,
        headers: {
          "Content-Type": row.mime_type || detectMimeFromPath(p),
          "Cache-Control": isImmutable
            ? "public, max-age=31536000, immutable"
            : "public, max-age=0, must-revalidate",
        },
      });
    }
  }
  return null;
}

async function importDriveAesKey(secretKey) {
  const raw = base64ToUint8Array(secretKey.trim());
  const keyBytes =
    raw.byteLength === 32
      ? raw
      : new Uint8Array(
          await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secretKey))
        );
  return crypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

async function encryptDriveTokenWorker(plaintext, secretKey) {
  const key = await importDriveAesKey(secretKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      new TextEncoder().encode(plaintext)
    )
  );
  return `v1.${uint8ArrayToBase64(iv)}.${uint8ArrayToBase64(cipher)}`;
}

async function decryptDriveTokenWorker(payload, secretKey) {
  const parts = String(payload || "").split(".");
  if (parts.length !== 3 || parts[0] !== "v1") {
    throw new Error("Invalid encrypted token");
  }
  const key = await importDriveAesKey(secretKey);
  const iv = base64ToUint8Array(parts[1]);
  const cipher = base64ToUint8Array(parts[2]);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    cipher
  );
  return new TextDecoder().decode(plain);
}

async function exchangeGoogleCodeWorker(code, clientId, clientSecret) {
  const form = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: "postmessage",
    grant_type: "authorization_code",
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || "OAuth code exchange failed");
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: Number(data.expires_in || 3500),
  };
}

async function getCachedDriveAccessToken(env, userId, encryptedRefreshToken) {
  const cache = caches.default;
  const cacheKey = new Request(`https://puffytrip-internal/drive-token/${encodeURIComponent(userId)}`);
  const cached = await cache.match(cacheKey);
  if (cached) {
    const data = await cached.json().catch(() => null);
    if (data?.accessToken) return data.accessToken;
  }

  const refreshToken = await decryptDriveTokenWorker(
    encryptedRefreshToken,
    env.TOKEN_ENCRYPTION_KEY
  );
  const form = new URLSearchParams({
    refresh_token: refreshToken,
    client_id: env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "",
    client_secret: env.GOOGLE_CLIENT_SECRET || "",
    grant_type: "refresh_token",
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || "Drive refresh failed");
  }
  const ttl = Math.max(60, Math.min(2700, Number(data.expires_in || 3500) - 600));
  await cache.put(
    cacheKey,
    new Response(JSON.stringify({ accessToken: data.access_token }), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": `public, max-age=${ttl}`,
      },
    })
  );
  return data.access_token;
}

async function ensureDriveFolderWorker(accessToken, name, parentId) {
  const escaped = String(name || "PuffyTrip").replace(/'/g, "\\'");
  const parentClause = parentId
    ? ` and '${parentId}' in parents`
    : " and 'root' in parents";
  const q = `mimeType = 'application/vnd.google-apps.folder' and name = '${escaped}' and trashed = false${parentClause}`;
  const sRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=1`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (sRes.ok) {
    const sData = await sRes.json();
    if (sData.files?.[0]?.id) return sData.files[0].id;
  }
  const cRes = await fetch("https://www.googleapis.com/drive/v3/files", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name,
      mimeType: "application/vnd.google-apps.folder",
      ...(parentId ? { parents: [parentId] } : {}),
    }),
  });
  if (!cRes.ok) throw new Error("Failed to create Drive folder");
  const created = await cRes.json();
  return created.id;
}

async function isTripMemberInD1(db, tripId, userId) {
  if (!tripId || !userId) return false;
  const ownerRow = await db
    .prepare("SELECT id FROM trips WHERE id = ? AND owner_id = ?")
    .bind(tripId, userId)
    .first();
  if (ownerRow) return true;
  const memRow = await db
    .prepare("SELECT id FROM trip_members WHERE trip_id = ? AND user_id = ?")
    .bind(tripId, userId)
    .first();
  return Boolean(memRow);
}

async function isTripOwnerInD1(db, tripId, userId) {
  if (!tripId || !userId) return false;
  const ownerRow = await db
    .prepare("SELECT id FROM trips WHERE id = ? AND owner_id = ?")
    .bind(tripId, userId)
    .first();
  if (ownerRow) return true;
  const memRow = await db
    .prepare("SELECT id FROM trip_members WHERE trip_id = ? AND user_id = ? AND role = 'owner'")
    .bind(tripId, userId)
    .first();
  return Boolean(memRow);
}

function mapD1PhotoRow(r) {
  return {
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
    voterIds: JSON.parse(r.voter_ids_json || "[]"),
    taggedUserIds: JSON.parse(r.tagged_user_ids_json || "[]"),
    isHidden: Boolean(Number(r.is_hidden || 0)),
    caption: r.caption || "",
    createdAt: r.created_at,
  };
}

async function handlePushSubscribe(request, env, session) {
  const body = await request.json().catch(() => ({}));
  const endpoint = String(body.endpoint || "").trim();
  const p256dh = String(body.keys?.p256dh || "").trim();
  const auth = String(body.keys?.auth || "").trim();
  if (!endpoint || !p256dh || !auth) {
    return jsonResponse({ error: "Missing push subscription keys" }, 400);
  }
  await env.DB.prepare(
    "INSERT OR REPLACE INTO push_subscriptions (endpoint, p256dh, auth, user_id, user_email, platform, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(
      endpoint,
      p256dh,
      auth,
      session ? session.uid : String(body.userId || ""),
      session ? session.email : String(body.userEmail || "").toLowerCase(),
      String(body.platform || "web"),
      new Date().toISOString()
    )
    .run();
  return jsonResponse({ ok: true });
}

function b64UrlEncode(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64UrlDecode(str) {
  const clean = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = clean.length % 4 === 0 ? "" : "=".repeat(4 - (clean.length % 4));
  const bin = atob(clean + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concatBytes(...arrays) {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

async function hkdfDerive(salt, ikmBytes, infoBytes, lengthBytes) {
  const baseKey = await crypto.subtle.importKey("raw", ikmBytes, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info: infoBytes },
    baseKey,
    lengthBytes * 8
  );
  return new Uint8Array(bits);
}

async function createVapidJwt(endpointUrl, subject, privateJwkJson) {
  const u = new URL(endpointUrl);
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const enc = new TextEncoder();
  const headerB64 = b64UrlEncode(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claimsB64 = b64UrlEncode(enc.encode(JSON.stringify({ aud: u.origin, exp, sub: subject })));
  const signingInput = `${headerB64}.${claimsB64}`;
  const key = await crypto.subtle.importKey(
    "jwk",
    JSON.parse(privateJwkJson),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(signingInput))
  );
  return `${signingInput}.${b64UrlEncode(sig)}`;
}

async function encryptWebPushPayload(p256dhB64, authB64, payloadJson) {
  const enc = new TextEncoder();
  const uaPublicBytes = b64UrlDecode(p256dhB64);
  const authSecret = b64UrlDecode(authB64);
  const uaPublicKey = await crypto.subtle.importKey(
    "raw",
    uaPublicBytes,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );
  const localKp = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"]
  );
  const asPublicBytes = new Uint8Array(await crypto.subtle.exportKey("raw", localKp.publicKey));
  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: uaPublicKey }, localKp.privateKey, 256)
  );
  const keyInfo = concatBytes(enc.encode("WebPush: info\0"), uaPublicBytes, asPublicBytes);
  const ikm = await hkdfDerive(authSecret, sharedSecret, keyInfo, 32);
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const cekBytes = await hkdfDerive(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonceBytes = await hkdfDerive(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const cek = await crypto.subtle.importKey("raw", cekBytes, "AES-GCM", false, ["encrypt"]);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonceBytes },
      cek,
      concatBytes(enc.encode(payloadJson), new Uint8Array([0x02]))
    )
  );
  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096, false);
  header[20] = asPublicBytes.length;
  return concatBytes(header, asPublicBytes, ciphertext);
}

async function sendWebPushMessage(sub, payload, vapidPublicKey, vapidPrivateJwk) {
  const jwt = await createVapidJwt(sub.endpoint, "mailto:kingofgun0058@gmail.com", vapidPrivateJwk);
  const body = await encryptWebPushPayload(sub.p256dh, sub.auth, JSON.stringify(payload));
  const res = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      Authorization: `vapid t=${jwt}, k=${vapidPublicKey}`,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "86400",
      Urgency: "high",
    },
    body,
  });
  return { ok: res.ok, status: res.status, gone: res.status === 404 || res.status === 410 };
}

function computeStatePushEventsWorker(prevState, nextState) {
  if (!prevState || !nextState) return [];
  const jobs = [];
  const nextTrips = Array.isArray(nextState.trips) ? nextState.trips : [];
  const nextMembers = Array.isArray(nextState.members) ? nextState.members : [];
  const prevExpenses = Array.isArray(prevState.expenses) ? prevState.expenses : [];
  const nextExpenses = Array.isArray(nextState.expenses) ? nextState.expenses : [];
  const prevRequests = Array.isArray(prevState.requests) ? prevState.requests : [];
  const nextRequests = Array.isArray(nextState.requests) ? nextState.requests : [];
  const prevPlaces = Array.isArray(prevState.places) ? prevState.places : [];
  const nextPlaces = Array.isArray(nextState.places) ? nextState.places : [];

  const emailByUid = new Map();
  for (const m of nextMembers) {
    if (m.userId && m.profile?.email) emailByUid.set(m.userId, m.profile.email.toLowerCase());
  }
  const collectEmails = (uids) => uids.map((u) => emailByUid.get(u)).filter(Boolean);

  const prevExpMap = new Map(prevExpenses.map((e) => [e.id, e]));
  for (const exp of nextExpenses) {
    const trip = nextTrips.find((t) => t.id === exp.tripId);
    const payer = nextMembers.find((m) => m.userId === exp.paidBy)?.profile;
    const oldExp = prevExpMap.get(exp.id);
    if (!oldExp) {
      const splitList = Array.isArray(exp.splitAmong) ? exp.splitAmong : [];
      const settledSet = new Set(exp.settledBy || []);
      const targets = splitList.filter((u) => u !== exp.paidBy && !settledSet.has(u));
      if (targets.length > 0) {
        jobs.push({
          targetUserIds: targets,
          targetEmails: collectEmails(targets),
          title: `💸 บิลใหม่: ${exp.title}`,
          body: `${payer?.displayName || "เพื่อน"} เพิ่มบิลในทริป "${trip?.title || "ทริป"}"`,
          tag: `bill-new-${exp.id}`,
          url: `/?tripId=${exp.tripId}`,
        });
      }
    } else {
      const oldSettled = new Set(oldExp.settledBy || []);
      for (const uid of exp.settledBy || []) {
        if (!oldSettled.has(uid) && uid !== exp.paidBy) {
          const mem = nextMembers.find((m) => m.userId === uid)?.profile;
          jobs.push({
            targetUserIds: [exp.paidBy],
            targetEmails: collectEmails([exp.paidBy]),
            title: `✅ ${mem?.displayName || "เพื่อน"} จ่ายบิลแล้ว!`,
            body: `บิล "${exp.title}" (${trip?.title || "ทริป"})`,
            tag: `bill-settled-${exp.id}-${uid}`,
            url: `/?tripId=${exp.tripId}`,
          });
        }
      }
    }
  }

  const prevReqMap = new Map(prevRequests.map((r) => [r.id, r]));
  for (const req of nextRequests) {
    const oldReq = prevReqMap.get(req.id);
    const trip = nextTrips.find((t) => t.id === req.tripId);
    if (!oldReq && req.status === "pending") {
      const managers = nextMembers
        .filter(
          (m) =>
            m.tripId === req.tripId &&
            (m.role === "owner" || m.role === "co_owner" || m.userId === trip?.ownerId) &&
            m.userId !== req.userId
        )
        .map((m) => m.userId);
      const uniqueTargets = Array.from(
        new Set(trip?.ownerId && trip.ownerId !== req.userId ? [trip.ownerId, ...managers] : managers)
      );
      if (uniqueTargets.length > 0) {
        jobs.push({
          targetUserIds: uniqueTargets,
          targetEmails: collectEmails(uniqueTargets),
          title: `🙋 มีคำขอเข้าทริป "${trip?.title || "ทริป"}"`,
          body: `${req.profile?.displayName || "เพื่อน"} ขอเข้าร่วมทริป`,
          tag: `req-new-${req.id}`,
          url: `/?tripId=${req.tripId}`,
        });
      }
    } else if (oldReq && oldReq.status === "pending" && req.status === "approved") {
      jobs.push({
        targetUserIds: [req.userId],
        targetEmails: req.profile?.email ? [req.profile.email.toLowerCase()] : collectEmails([req.userId]),
        title: `🎉 ได้รับอนุมัติเข้าทริปแล้ว!`,
        body: `ยินดีต้อนรับเข้าสู่ทริป "${trip?.title || "ทริป"}"`,
        tag: `req-ok-${req.id}`,
        url: `/?tripId=${req.tripId}`,
      });
    }
  }

  const prevPlaceIds = new Set(prevPlaces.map((p) => p.id));
  for (const pl of nextPlaces) {
    if (!prevPlaceIds.has(pl.id)) {
      const trip = nextTrips.find((t) => t.id === pl.tripId);
      const targets = nextMembers
        .filter((m) => m.tripId === pl.tripId && m.userId !== pl.addedBy?.id)
        .map((m) => m.userId);
      if (targets.length > 0) {
        jobs.push({
          targetUserIds: targets,
          targetEmails: collectEmails(targets),
          title: `📍 สถานที่ใหม่: ${pl.name}`,
          body: `${pl.addedBy?.displayName || "เพื่อน"} ปักหมุดลงทริป "${trip?.title || "ทริป"}"`,
          tag: `place-${pl.id}`,
          url: `/?tripId=${pl.tripId}`,
        });
      }
    }
  }
  return jobs.slice(0, 6);
}

async function dispatchPushForStateDiffInD1(db, prevState, nextState, env) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_JWK) return;
  const jobs = computeStatePushEventsWorker(prevState, nextState);
  if (jobs.length === 0) return;

  const allSubs = await db
    .prepare("SELECT endpoint, p256dh, auth, user_id, user_email FROM push_subscriptions")
    .all();
  const subs = allSubs?.results || [];
  if (subs.length === 0) return;

  const goneEndpoints = [];
  for (const job of jobs) {
    const idSet = new Set(job.targetUserIds);
    const emailSet = new Set(job.targetEmails.map((e) => e.toLowerCase()));
    const matched = subs.filter(
      (s) => idSet.has(s.user_id) || (s.user_email && emailSet.has(s.user_email.toLowerCase()))
    );
    for (const sub of matched) {
      try {
        const res = await sendWebPushMessage(
          sub,
          { title: job.title, body: job.body, tag: job.tag, url: job.url },
          env.VAPID_PUBLIC_KEY,
          env.VAPID_PRIVATE_JWK
        );
        if (res.gone) goneEndpoints.push(sub.endpoint);
      } catch {
        // Ignore single delivery failure
      }
    }
  }
  if (goneEndpoints.length > 0) {
    await db.batch(
      goneEndpoints.map((ep) => db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").bind(ep))
    );
  }
}

async function handleWorkerRequest(request, env, ctx) {
  const url = new URL(request.url);
  const pathname = url.pathname;

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

    if (pathname === "/health") {
      return new Response("ok\n", {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }

    if (pathname === "/api/health") {
      const needStaticStats =
        !cachedStaticStats || Date.now() - cachedStaticStatsAt > 10 * 60 * 1000;
      const [res, staticRes, weddingRes, stockRes, photoCountRes, logStatsRes] = await Promise.all([
        env.DB.prepare(
          `SELECT
            (SELECT revision FROM app_state WHERE id = 'main') AS revision,
            (SELECT updated_at FROM app_state WHERE id = 'main') AS updated_at,
            COALESCE((SELECT LENGTH(state_json) FROM app_state WHERE id = 'main'), 0) AS state_bytes,
            (SELECT COUNT(*) FROM media_files) AS media_count,
            COALESCE((SELECT SUM(size_bytes) FROM media_files), 0) AS media_bytes`
        )
          .all()
          .catch(() => null),
        needStaticStats
          ? env.DB.prepare(
              "SELECT COUNT(*) AS static_count, COALESCE(SUM(LENGTH(data_b64)), 0) AS static_b64_bytes FROM static_assets"
            )
              .first()
              .catch(() => null)
          : Promise.resolve(cachedStaticStats),
        env.DB_WEDDING
          ? env.DB_WEDDING.prepare("SELECT 1 AS ok")
              .all()
              .catch(() => null)
          : Promise.resolve(null),
        env.DB_STOCK
          ? env.DB_STOCK.prepare("SELECT 1 AS ok")
              .all()
              .catch(() => null)
          : Promise.resolve(null),
        env.DB.prepare("SELECT COUNT(*) AS cnt FROM trip_photos")
          .first()
          .catch(() => null),
        env.DB.prepare(
          "SELECT COUNT(*) AS cnt, COALESCE(SUM(LENGTH(id) + LENGTH(action) + LENGTH(actor_email) + LENGTH(actor_name) + LENGTH(detail) + LENGTH(created_at)), 0) AS bytes FROM activity_logs"
        )
          .first()
          .catch(() => null),
      ]);
      if (needStaticStats && staticRes) {
        cachedStaticStats = {
          static_count: Number(staticRes.static_count || 0),
          static_b64_bytes: Number(staticRes.static_b64_bytes || 0),
        };
        cachedStaticStatsAt = Date.now();
      }
      const row = res?.results?.[0] || null;
      const puffytripBytes = Number(res?.meta?.size_after || 0);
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
      const limitBytes = 5 * 1000 * 1000 * 1000; // 5 GB Total storage (Workers Free)
      const perDbLimitBytes = 500 * 1000 * 1000; // 500 MB per DB (Workers Free)
      return jsonResponse({
        ok: true,
        revision: row ? Number(row.revision || 0) : 0,
        updatedAt: row ? row.updated_at : null,
        database: "cloudflare-d1",
        driveConfigured: Boolean(
          env.NEXT_PUBLIC_GOOGLE_CLIENT_ID &&
            env.GOOGLE_CLIENT_SECRET &&
            env.TOKEN_ENCRYPTION_KEY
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
            staticBytes: Number(cachedStaticStats?.static_b64_bytes || staticRes?.static_b64_bytes || 0),
            staticCount: Number(cachedStaticStats?.static_count || staticRes?.static_count || 0),
          },
        },
      });
    }

    if (pathname === "/api/auth/config") {
      const clientId = env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
      return jsonResponse({
        hasClientId: Boolean(clientId && clientId.includes(".apps.googleusercontent.com")),
        clientId,
      });
    }

    if (pathname === "/api/auth/session") {
      if (request.method === "GET") {
        const session = await getVerifiedSession(request, env);
        return jsonResponse({
          authenticated: Boolean(session),
          user: session
            ? { id: session.uid, email: session.email, displayName: session.name }
            : null,
        });
      }

      if (request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        const accessToken = String(body.accessToken || "").trim();
        if (!accessToken) {
          return jsonResponse({ error: "Missing Google access token" }, 400);
        }
        const gRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!gRes.ok) {
          return jsonResponse({ error: "Google token verification failed" }, 401);
        }
        const profile = await gRes.json();
        const email = String(profile?.email || "").trim().toLowerCase();
        const sub = String(profile?.sub || "").trim();
        if (!email || !sub) {
          return jsonResponse({ error: "Invalid Google profile payload" }, 401);
        }
        const userProfile = {
          id: `google_${sub}`,
          email,
          displayName: String(profile.name || email.split("@")[0] || "Traveler"),
          avatarUrl:
            String(profile.picture || "") ||
            `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(email)}`,
        };
        const token = await signSessionToken(
          {
            uid: userProfile.id,
            email: userProfile.email,
            name: userProfile.displayName,
            exp: Date.now() + SESSION_MAX_AGE_SEC * 1000,
          },
          env
        );
        const headers = new Headers({
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        });
        appendSessionCookies(headers, token, request, false);
        return new Response(JSON.stringify({ ok: true, user: userProfile }), {
          status: 200,
          headers,
        });
      }

      if (request.method === "DELETE") {
        const headers = new Headers({
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        });
        appendSessionCookies(headers, "", request, true);
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers,
        });
      }
    }

    if (request.method === "POST" && pathname === "/api/resolve-map-link") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      return handleResolveMapLink(request, env);
    }

    if (request.method === "POST" && pathname === "/api/search-places") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      return handleSearchPlaces(request);
    }

    if (request.method === "POST" && pathname === "/api/verify-slip") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      const apiKey = String(env.SLIPOK_API_KEY || "").trim();
      const branchId = String(env.SLIPOK_BRANCH_ID || "").trim();
      if (!apiKey || !branchId) {
        return jsonResponse({ ok: true, configured: false });
      }
      try {
        const body = await request.json().catch(() => ({}));
        const qrPayload = String(body.qrPayload || "").trim();
        if (!qrPayload) {
          return jsonResponse({ ok: false, error: "Missing qrPayload" }, 400);
        }
        const expected =
          typeof body.expectedAmount === "number" && body.expectedAmount > 0
            ? body.expectedAmount
            : 0;
        const res = await fetch(
          `https://api.slipok.com/api/line/apikey/${encodeURIComponent(branchId)}`,
          {
            method: "POST",
            headers: {
              "x-authorization": apiKey,
              "Content-Type": "application/json",
            },
            signal: AbortSignal.timeout(7000),
            body: JSON.stringify({
              data: qrPayload,
              amount: expected > 0 ? expected : undefined,
              log: true,
            }),
          }
        );
        const json = await res.json().catch(() => null);
        if (res.ok && json?.success && json.data) {
          const d = json.data;
          return jsonResponse({
            ok: true,
            configured: true,
            verified: true,
            data: {
              transRef: d.transRef,
              sendingBankCode: d.sendingBank,
              senderName: d.sender?.displayName || d.sender?.name,
              receiverName: d.receiver?.displayName || d.receiver?.name,
              senderAccount: d.sender?.account?.value,
              detectedAmount: typeof d.amount === "number" ? d.amount : undefined,
              transferTimeText: [d.transDate, d.transTime]
                .filter(Boolean)
                .join(" "),
            },
          });
        }
        const code = Number(json?.code || 0);
        if (code === 1014 && json?.data) {
          const d = json.data;
          const amountMatches =
            expected <= 0 ||
            (typeof d.amount === "number" && Math.abs(d.amount - expected) <= 1);
          if (amountMatches) {
            return jsonResponse({
              ok: true,
              configured: true,
              verified: true,
              data: {
                transRef: d.transRef,
                sendingBankCode: d.sendingBank,
                senderName: d.sender?.displayName || d.sender?.name,
                receiverName: d.receiver?.displayName || d.receiver?.name,
                senderAccount: d.sender?.account?.value,
                detectedAmount:
                  typeof d.amount === "number" ? d.amount : undefined,
                transferTimeText: [d.transDate, d.transTime]
                  .filter(Boolean)
                  .join(" "),
              },
            });
          }
        }
        if (code === 1012 || code === 1013 || code === 1014) {
          return jsonResponse({
            ok: true,
            configured: true,
            verified: false,
            code,
            message: json?.message || "สลิปไม่ผ่านเงื่อนไขการตรวจสอบ",
          });
        }
        return jsonResponse({
          ok: true,
          configured: true,
          verified: false,
          fallback: true,
          code,
          message: json?.message || "SlipOK ไม่พร้อมใช้งานชั่วคราว",
        });
      } catch {
        return jsonResponse({
          ok: true,
          configured: true,
          verified: false,
          fallback: true,
          message: "ไม่สามารถเชื่อมต่อ SlipOK ได้ชั่วคราว",
        });
      }
    }

    if (request.method === "GET" && pathname === "/api/place-photos") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      const mapsUrl = String(url.searchParams.get("mapsUrl") || "").trim();
      const name = String(url.searchParams.get("name") || "").trim();
      const province = String(url.searchParams.get("province") || "").trim();
      const photos = [];
      const seen = new Set();
      const normalizePhoto = (raw) => {
        const cleaned = String(raw || "").replace(/&amp;/g, "&").trim();
        if (!cleaned || cleaned.includes("default-user") || cleaned.includes("photo.jpg")) {
          return "";
        }
        const base = cleaned.replace(/=[whs]\d+[^"'\s\\]*$/i, "");
        return `${base}=w900-h600-k-no`;
      };
      const extractFromHtml = (html) => {
        if (!html) return;
        const unescaped = html
          .replace(/\\u003d/gi, "=")
          .replace(/\\u0026/gi, "&")
          .replace(/\\\//g, "/");
        const ogMatch = unescaped.match(
          /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i
        );
        const ogUrl = (ogMatch?.[1] || ogMatch?.[2] || "").trim();
        if (ogUrl && /googleusercontent\.com|ggpht\.com/i.test(ogUrl)) {
          const n = normalizePhoto(ogUrl);
          if (n && !seen.has(n) && photos.length < 6) {
            seen.add(n);
            photos.push(n);
          }
        }
        const matches =
          unescaped.match(
            /https:\/\/lh[0-9]\.googleusercontent\.com\/(?:p|gps-cs-s|gps-proxy)\/[A-Za-z0-9_-]+(?:=[A-Za-z0-9_-]+)?/g
          ) || [];
        for (const m of matches) {
          if (photos.length >= 6) break;
          const n = normalizePhoto(m);
          if (n && !seen.has(n)) {
            seen.add(n);
            photos.push(n);
          }
        }
      };
      const fetchHtml = async (targetUrl) => {
        try {
          const res = await fetch(targetUrl, {
            method: "GET",
            redirect: "follow",
            signal: AbortSignal.timeout(5500),
            headers: {
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
              "Accept-Language": "th,en;q=0.9",
            },
          });
          return res.ok ? await res.text() : "";
        } catch {
          return "";
        }
      };
      if (/^https?:\/\//i.test(mapsUrl)) {
        extractFromHtml(await fetchHtml(mapsUrl));
      }
      if (photos.length < 2 && name) {
        const q = [name, province].filter(Boolean).join(" ");
        extractFromHtml(
          await fetchHtml(`https://www.google.com/maps/search/${encodeURIComponent(q)}`)
        );
      }
      return jsonResponse({ photos }, 200);
    }

    if (request.method === "GET" && pathname === "/api/push/config") {
      const publicKey = env.VAPID_PUBLIC_KEY || "";
      return jsonResponse({ enabled: Boolean(publicKey && env.VAPID_PRIVATE_JWK), publicKey });
    }

    if (request.method === "POST" && pathname === "/api/push/subscribe") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      return handlePushSubscribe(request, env, session);
    }

    if (request.method === "DELETE" && pathname === "/api/push/subscribe") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      const body = await request.json().catch(() => ({}));
      const ep = String(body.endpoint || "").trim();
      if (ep) {
        await env.DB.prepare(
          "DELETE FROM push_subscriptions WHERE endpoint = ? AND (user_id = ? OR LOWER(user_email) = ?)"
        )
          .bind(ep, session.uid, session.email)
          .run();
      }
      return jsonResponse({ ok: true });
    }

    if (request.method === "POST" && pathname === "/api/push/test") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_JWK) {
        return jsonResponse({ ok: false, sent: 0 });
      }
      const body = await request.json().catch(() => ({}));
      const ep = String(body.endpoint || "").trim();
      let rows = [];
      if (ep) {
        const res = await env.DB.prepare(
          "SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE endpoint = ? AND (user_id = ? OR LOWER(user_email) = ?)"
        )
          .bind(ep, session.uid, session.email)
          .all();
        rows = res?.results || [];
      } else {
        const res = await env.DB.prepare(
          "SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ? OR LOWER(user_email) = ?"
        )
          .bind(session.uid, session.email)
          .all();
        rows = res?.results || [];
      }
      let sent = 0;
      for (const sub of rows) {
        try {
          const res = await sendWebPushMessage(
            sub,
            {
              title: body.title || "🔔 เปิดแจ้งเตือน PuffyTrip บนอุปกรณ์แล้ว!",
              body:
                body.body ||
                "เมื่อมีบิลใหม่ เพื่อนกดจ่าย หรือขอเข้าทริป ระบบจะแจ้งเตือนขึ้นอุปกรณ์นี้ทันที",
              tag: "puffytrip-welcome",
              url: "/",
            },
            env.VAPID_PUBLIC_KEY,
            env.VAPID_PRIVATE_JWK
          );
          if (res.ok) sent++;
          if (res.gone) {
            await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?")
              .bind(sub.endpoint)
              .run();
          }
        } catch {
          // Ignore single push error
        }
      }
      return jsonResponse({ ok: sent > 0, sent });
    }

    if (request.method === "PUT" && pathname === "/api/seed-static") {
      if (!env.DEPLOY_TOKEN) {
        return jsonResponse({ error: "Not enabled" }, 403);
      }
      const auth = request.headers.get("Authorization") || "";
      if (auth !== `Bearer ${env.DEPLOY_TOKEN}`) {
        return jsonResponse({ error: "Unauthorized" }, 401);
      }
      const body = await request.json().catch(() => null);
      const items = Array.isArray(body?.items) ? body.items : [];
      if (!items.length) return jsonResponse({ error: "No items" }, 400);
      const nowIso = new Date().toISOString();
      const stmts = items.map((it) =>
        env.DB.prepare(
          "INSERT OR REPLACE INTO static_assets (path, mime_type, data_b64, updated_at) VALUES (?, ?, ?, ?)"
        ).bind(
          String(it.path),
          String(it.mimeType || detectMimeFromPath(it.path)),
          String(it.dataB64),
          nowIso
        )
      );
      await env.DB.batch(stmts);
      cachedStaticStats = null;
      cachedStaticStatsAt = 0;
      return jsonResponse({ ok: true, count: items.length });
    }

    if (request.method === "GET" && pathname === "/api/state") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      const row = await env.DB.prepare(
        "SELECT revision, updated_at, state_json FROM app_state WHERE id = ?"
      )
        .bind("main")
        .first();
      if (!row) {
        return jsonResponse({ revision: 0, updatedAt: null, state: null });
      }
      return jsonResponse({
        revision: Number(row.revision),
        updatedAt: row.updated_at,
        state: JSON.parse(row.state_json),
      });
    }

    if (request.method === "PUT" && pathname === "/api/state") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      const isAdmin = ADMIN_EMAILS.includes(session.email);

      const body = await request.json().catch(() => null);
      if (!body || !body.state || typeof body.state !== "object") {
        return jsonResponse({ error: "Missing state payload" }, 400);
      }
      const existing = await env.DB.prepare(
        "SELECT revision, state_json FROM app_state WHERE id = ?"
      )
        .bind("main")
        .first();
      const prevState = existing?.state_json ? JSON.parse(existing.state_json) : null;

      if (!isAdmin && prevState) {
        const prevUsers = Array.isArray(prevState.users) ? prevState.users : [];
        const actorRec = prevUsers.find(
          (u) =>
            u?.id === session.uid ||
            String(u?.email || "").trim().toLowerCase() === session.email
        );
        if (actorRec?.status === "suspended") {
          return jsonResponse({ error: "บัญชีถูกระงับการใช้งานชั่วคราว" }, 403);
        }

        const prevTrips = Array.isArray(prevState.trips) ? prevState.trips : [];
        const nextTrips = Array.isArray(body.state.trips) ? body.state.trips : [];
        const nextTripIds = new Set(nextTrips.map((t) => t?.id).filter(Boolean));
        for (const pt of prevTrips) {
          if (pt?.id && !nextTripIds.has(pt.id) && pt.ownerId !== session.uid) {
            return jsonResponse(
              { error: "เฉพาะหัวหน้าทริปหรือ Admin เท่านั้นที่ลบทริปนี้ได้" },
              403
            );
          }
        }

        if (Array.isArray(body.state.users)) {
          const prevUserByKey = new Map();
          for (const pu of prevUsers) {
            if (pu?.id) prevUserByKey.set(`id:${pu.id}`, pu);
            if (pu?.email) prevUserByKey.set(`em:${String(pu.email).toLowerCase()}`, pu);
          }
          body.state.users = body.state.users.map((u) => {
            const emLower = String(u?.email || "").trim().toLowerCase();
            const prevU =
              prevUserByKey.get(`id:${u?.id}`) || prevUserByKey.get(`em:${emLower}`);
            return {
              ...u,
              role: ADMIN_EMAILS.includes(emLower) ? "admin" : prevU?.role || "user",
              status: prevU?.status || "active",
            };
          });
        }
      }

      const nextRevision = (existing ? Number(existing.revision) : 0) + 1;
      const updatedAt = new Date().toISOString();

      const incomingLogs = Array.isArray(body.state.activityLogs)
        ? body.state.activityLogs
        : [];
      const legacyLogs = Array.isArray(prevState?.activityLogs)
        ? prevState.activityLogs
        : [];
      const stateForStorage = { ...body.state };
      delete stateForStorage.activityLogs;

      await env.DB.prepare(
        "INSERT OR REPLACE INTO app_state (id, revision, updated_at, state_json) VALUES (?, ?, ?, ?)"
      )
        .bind("main", nextRevision, updatedAt, JSON.stringify(stateForStorage))
        .run();

      await mirrorStateTablesInD1(env.DB, {
        ...stateForStorage,
        activityLogs: [...incomingLogs, ...legacyLogs],
      });

      if (prevState) {
        ctx.waitUntil(
          dispatchPushForStateDiffInD1(env.DB, prevState, body.state, env).catch(() => {})
        );
      }

      return jsonResponse({ ok: true, revision: nextRevision, updatedAt });
    }

    if (pathname === "/api/activity-logs") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      await migrateLegacyStateLogsIfNeeded(env.DB);

      if (request.method === "GET") {
        if (!ADMIN_EMAILS.includes(session.email)) {
          return jsonResponse({ error: "Forbidden" }, 403);
        }
        const emailFilter = (url.searchParams.get("email") || "")
          .trim()
          .toLowerCase();
        const countsOnly = url.searchParams.get("countsOnly") === "1";
        const lite = url.searchParams.get("lite") === "1";
        const rawLimit = Number(
          url.searchParams.get("limit") || (emailFilter ? MAX_LOGS_PER_USER : 300)
        );
        const limit = Math.max(
          1,
          Math.min(MAX_LOGS_PER_USER, Number.isFinite(rawLimit) ? rawLimit : 300)
        );

        const { userCounts, totalCount } = lite
          ? { userCounts: {}, totalCount: 0 }
          : await getActivityLogCountsInD1(env.DB);
        if (countsOnly) {
          return jsonResponse({
            ok: true,
            logs: [],
            userCounts,
            totalCount,
            maxPerUser: MAX_LOGS_PER_USER,
          });
        }

        const rowsRes = emailFilter
          ? await env.DB.prepare(
              `SELECT id, action, actor_email AS actorEmail, actor_name AS actorName, detail, created_at AS createdAt,
                      ip_address AS ipAddress, request_url AS requestUrl, http_method AS httpMethod,
                      status_code AS statusCode, user_agent AS userAgent
               FROM activity_logs
               WHERE LOWER(actor_email) = ?
               ORDER BY created_at DESC
               LIMIT ?`
            )
              .bind(emailFilter, limit)
              .all()
          : await env.DB.prepare(
              `SELECT id, action, actor_email AS actorEmail, actor_name AS actorName, detail, created_at AS createdAt,
                      ip_address AS ipAddress, request_url AS requestUrl, http_method AS httpMethod,
                      status_code AS statusCode, user_agent AS userAgent
               FROM activity_logs
               ORDER BY created_at DESC
               LIMIT ?`
            )
              .bind(limit)
              .all();

        let userTraces = {};
        if (!lite) {
          const tracesRes = await env.DB.prepare(
            `SELECT LOWER(email) AS email, last_ip AS lastIp, last_url AS lastUrl,
                    last_method AS lastMethod, last_user_agent AS lastUserAgent, last_seen_at AS lastSeenAt
             FROM user_access_traces`
          )
            .all()
            .catch(() => null);
          for (const row of tracesRes?.results || []) {
            if (row?.email) userTraces[row.email] = row;
          }
        }

        return jsonResponse({
          ok: true,
          logs: rowsRes?.results || [],
          userCounts,
          totalCount,
          userTraces,
          maxPerUser: MAX_LOGS_PER_USER,
        });
      }

      if (request.method === "POST") {
        const body = await request.json().catch(() => null);
        const rawItems = Array.isArray(body?.logs)
          ? body.logs
          : body?.log
          ? [body.log]
          : [];
        const reqIp = request.headers.get("CF-Connecting-IP") || "";
        const reqUa = request.headers.get("User-Agent") || "";
        const items = rawItems.map((it) => ({
          ...it,
          actorEmail: session.email,
          actorName: session.name,
        }));
        if (items.length === 0) {
          return jsonResponse({ error: "No logs provided" }, 400);
        }
        const inserted = await upsertActivityLogsAndTrimInD1(env.DB, items);
        await env.DB.prepare(
          `INSERT INTO user_access_traces (email, last_ip, last_url, last_method, last_user_agent, last_seen_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(email) DO UPDATE SET
             last_ip = excluded.last_ip,
             last_url = excluded.last_url,
             last_method = excluded.last_method,
             last_user_agent = excluded.last_user_agent,
             last_seen_at = excluded.last_seen_at`
        )
          .bind(session.email.toLowerCase(), reqIp, url.pathname, request.method, reqUa, new Date().toISOString())
          .run()
          .catch(() => {});
        return jsonResponse({ ok: true, inserted });
      }

      if (request.method === "DELETE") {
        if (!ADMIN_EMAILS.includes(session.email)) {
          return jsonResponse({ error: "Forbidden" }, 403);
        }
        const body = await request.json().catch(() => null);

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

        let delResult;
        if (mode === "all") {
          delResult = await env.DB.prepare("DELETE FROM activity_logs").run();
        } else if (mode === "older_than" && cutoffIso) {
          delResult = await env.DB.prepare(
            "DELETE FROM activity_logs WHERE created_at < ?"
          )
            .bind(cutoffIso)
            .run();
        } else if (mode === "user" && targetEmail) {
          if (cutoffIso) {
            delResult = await env.DB.prepare(
              "DELETE FROM activity_logs WHERE LOWER(actor_email) = ? AND created_at < ?"
            )
              .bind(targetEmail, cutoffIso)
              .run();
          } else {
            delResult = await env.DB.prepare(
              "DELETE FROM activity_logs WHERE LOWER(actor_email) = ?"
            )
              .bind(targetEmail)
              .run();
          }
        } else {
          return jsonResponse({ error: "Invalid clear mode" }, 400);
        }

        const { userCounts, totalCount } = await getActivityLogCountsInD1(env.DB);
        return jsonResponse({
          ok: true,
          deletedCount: Number(delResult?.meta?.changes || 0),
          remainingCount: totalCount,
          userCounts,
          totalCount,
          maxPerUser: MAX_LOGS_PER_USER,
        });
      }
    }

    if (request.method === "POST" && pathname === "/api/media") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);

      const body = await request.json().catch(() => ({}));
      const rawB64 = String(body.dataBase64 || "").replace(/^data:[^;]+;base64,/, "");
      if (!rawB64) return jsonResponse({ error: "Missing media data" }, 400);
      if (rawB64.length > MAX_MEDIA_BASE64_CHARS) {
        return jsonResponse({ error: "ไฟล์รูปภาพใหญ่เกินกำหนด (สูงสุด ~2 MB)" }, 413);
      }
      const mimeType = String(body.mimeType || "image/jpeg").trim().toLowerCase();
      if (!/^image\/(jpeg|jpg|png|webp|gif)$/.test(mimeType)) {
        return jsonResponse({ error: "อนุญาตเฉพาะไฟล์รูปภาพเท่านั้น" }, 400);
      }
      const filename = `${Date.now()}_${String(body.filename || "media.webp").replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const createdAt = new Date().toISOString();

      const stmts = [
        env.DB.prepare(
          "INSERT OR REPLACE INTO media_files (filename, mime_type, size_bytes, created_at) VALUES (?, ?, ?, ?)"
        ).bind(filename, mimeType, Math.floor(rawB64.length * 0.75), createdAt),
        env.DB.prepare("DELETE FROM media_chunks WHERE filename = ?").bind(filename),
      ];
      let idx = 0;
      for (let i = 0; i < rawB64.length; i += CHUNK_CHAR_LIMIT) {
        stmts.push(
          env.DB.prepare(
            "INSERT INTO media_chunks (filename, chunk_index, data_b64) VALUES (?, ?, ?)"
          ).bind(filename, idx++, rawB64.slice(i, i + CHUNK_CHAR_LIMIT))
        );
      }
      await env.DB.batch(stmts);
      return jsonResponse({ ok: true, url: `/api/media/${filename}` });
    }

    if (request.method === "GET" && pathname.startsWith("/api/media/")) {
      const filename = pathname.slice("/api/media/".length);
      const meta = await env.DB.prepare(
        "SELECT mime_type FROM media_files WHERE filename = ?"
      )
        .bind(filename)
        .first();
      if (!meta) return new Response("Not found", { status: 404 });
      const chunks = await env.DB.prepare(
        "SELECT data_b64 FROM media_chunks WHERE filename = ? ORDER BY chunk_index ASC"
      )
        .bind(filename)
        .all();
      const b64 = (chunks.results || []).map((r) => r.data_b64).join("");
      const bytes = base64ToUint8Array(b64);
      return new Response(bytes, {
        status: 200,
        headers: {
          "Content-Type": meta.mime_type,
          "Cache-Control": "public, max-age=31536000, immutable",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    // --- Zero-Storage Google Drive Photo Gallery Routes ---
    if (request.method === "GET" && pathname === "/api/drive/status") {
      const session = await getVerifiedSession(request, env);
      const userId = session ? session.uid : "";
      const hasClientSecret = Boolean(String(env.GOOGLE_CLIENT_SECRET || "").trim());
      const configured = Boolean(
        String(env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "").trim() &&
          hasClientSecret &&
          String(env.TOKEN_ENCRYPTION_KEY || "").trim()
      );
      if (!userId || !env.DB) {
        return jsonResponse({ configured, hasClientSecret, connected: false });
      }
      const rec = await env.DB.prepare(
        "SELECT google_email, root_folder_id, status FROM user_drive_tokens WHERE user_id = ?"
      )
        .bind(userId)
        .first();
      if (!rec || rec.status !== "connected") {
        return jsonResponse({ configured, hasClientSecret, connected: false });
      }
      return jsonResponse({
        configured,
        hasClientSecret,
        connected: true,
        googleEmail: rec.google_email || "",
        rootFolderId: rec.root_folder_id || "",
      });
    }

    if (request.method === "POST" && pathname === "/api/drive/connect") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      const body = await request.json().catch(() => ({}));
      const code = String(body.code || "").trim();
      const userId = session.uid;
      const userEmail = session.email;
      if (!code) {
        return jsonResponse({ error: "Missing OAuth code" }, 400);
      }
      const clientId = String(env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "").trim();
      const clientSecret = String(env.GOOGLE_CLIENT_SECRET || "").trim();
      const encKey = String(env.TOKEN_ENCRYPTION_KEY || "").trim();
      if (!clientId || !clientSecret || !encKey) {
        return jsonResponse(
          {
            error: "ยังไม่ได้ตั้งค่า GOOGLE_CLIENT_SECRET หรือ TOKEN_ENCRYPTION_KEY บนเซิร์ฟเวอร์",
            code: "MISSING_DRIVE_SECRET",
          },
          503
        );
      }
      try {
        const tokens = await exchangeGoogleCodeWorker(code, clientId, clientSecret);
        const existing = await env.DB.prepare(
          "SELECT encrypted_refresh_token, google_email FROM user_drive_tokens WHERE user_id = ?"
        )
          .bind(userId)
          .first();
        if (!tokens.refreshToken && !existing?.encrypted_refresh_token) {
          return jsonResponse(
            { error: "Google ไม่ได้ส่ง Refresh Token กลับมา กรุณากดอนุญาตใหม่อีกครั้ง" },
            400
          );
        }
        const encryptedRefresh = tokens.refreshToken
          ? await encryptDriveTokenWorker(tokens.refreshToken, encKey)
          : existing.encrypted_refresh_token;
        const rootFolderId = await ensureDriveFolderWorker(
          tokens.accessToken,
          "PuffyTrip"
        );
        const finalEmail = userEmail || existing?.google_email || "";
        await env.DB.prepare(
          "INSERT OR REPLACE INTO user_drive_tokens (user_id, google_email, encrypted_refresh_token, root_folder_id, status, updated_at) VALUES (?, ?, ?, ?, 'connected', ?)"
        )
          .bind(
            userId,
            finalEmail,
            encryptedRefresh,
            rootFolderId,
            new Date().toISOString()
          )
          .run();
        return jsonResponse({
          ok: true,
          connected: true,
          googleEmail: finalEmail,
          rootFolderId,
        });
      } catch (err) {
        return jsonResponse(
          { error: err instanceof Error ? err.message : "Connect Drive failed" },
          500
        );
      }
    }

    if (request.method === "DELETE" && pathname === "/api/drive/connect") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      await env.DB.prepare("DELETE FROM user_drive_tokens WHERE user_id = ?")
        .bind(session.uid)
        .run();
      return jsonResponse({ ok: true, connected: false });
    }

    if (request.method === "POST" && pathname === "/api/drive/upload-token") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      const body = await request.json().catch(() => ({}));
      const userId = session.uid;
      const tripId = String(body.tripId || "").trim();
      const tripTitle = String(body.tripTitle || "PuffyTrip Album").trim();
      if (!tripId) {
        return jsonResponse({ error: "Missing tripId" }, 400);
      }
      if (!(await isTripMemberInD1(env.DB, tripId, userId))) {
        return jsonResponse({ error: "Forbidden" }, 403);
      }
      if (!env.GOOGLE_CLIENT_SECRET || !env.TOKEN_ENCRYPTION_KEY) {
        return jsonResponse({ error: "Drive secret not configured" }, 503);
      }
      const rec = await env.DB.prepare(
        "SELECT encrypted_refresh_token, root_folder_id, status FROM user_drive_tokens WHERE user_id = ?"
      )
        .bind(userId)
        .first();
      if (!rec || rec.status !== "connected") {
        return jsonResponse({ error: "DRIVE_NOT_CONNECTED" }, 401);
      }
      try {
        const accessToken = await getCachedDriveAccessToken(
          env,
          userId,
          rec.encrypted_refresh_token
        );
        let rootFolderId = rec.root_folder_id;
        if (!rootFolderId) {
          rootFolderId = await ensureDriveFolderWorker(accessToken, "PuffyTrip");
          await env.DB.prepare(
            "UPDATE user_drive_tokens SET root_folder_id = ?, updated_at = ? WHERE user_id = ?"
          )
            .bind(rootFolderId, new Date().toISOString(), userId)
            .run();
        }
        const folderId = await ensureDriveFolderWorker(
          accessToken,
          tripTitle.slice(0, 80) || "PuffyTrip Album",
          rootFolderId
        );
        return jsonResponse({ accessToken, folderId, expiresIn: 2700 });
      } catch (err) {
        return jsonResponse(
          { error: err instanceof Error ? err.message : "Upload token failed" },
          500
        );
      }
    }

    if (request.method === "GET" && pathname === "/api/photos") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      const tripId = String(url.searchParams.get("tripId") || "").trim();
      const userId = session.uid;
      if (!tripId) {
        return jsonResponse({ error: "Missing tripId" }, 400);
      }
      if (!(await isTripMemberInD1(env.DB, tripId, userId))) {
        return jsonResponse({ error: "Forbidden" }, 403);
      }
      const rows = await env.DB.prepare(
        "SELECT * FROM trip_photos WHERE trip_id = ? ORDER BY COALESCE(taken_at, created_at) ASC"
      )
        .bind(tripId)
        .all();
      const shareRow = await env.DB.prepare(
        "SELECT trip_id, share_token, is_enabled, allow_download, updated_at FROM trip_photo_shares WHERE trip_id = ?"
      )
        .bind(tripId)
        .first();
      return jsonResponse({
        photos: (rows.results || []).map(mapD1PhotoRow),
        share: shareRow
          ? {
              tripId: shareRow.trip_id,
              shareToken: shareRow.share_token,
              isEnabled: Boolean(Number(shareRow.is_enabled || 0)),
              allowDownload: Boolean(Number(shareRow.allow_download || 0)),
              updatedAt: shareRow.updated_at,
            }
          : null,
      });
    }

    if (request.method === "POST" && pathname === "/api/photos") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      const body = await request.json().catch(() => ({}));
      const tripId = String(body.tripId || "").trim();
      const userId = session.uid;
      const items = Array.isArray(body.items) ? body.items : [];
      if (!tripId || items.length === 0) {
        return jsonResponse({ error: "Missing tripId or items" }, 400);
      }
      if (!(await isTripMemberInD1(env.DB, tripId, userId))) {
        return jsonResponse({ error: "Forbidden" }, 403);
      }
      const nowIso = new Date().toISOString();
      const stmts = [];
      const created = [];
      for (const raw of items) {
        if (!raw?.driveFileId) continue;
        const p = {
          id:
            raw.id ||
            `photo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          tripId,
          placeId: raw.placeId || null,
          uploaderId: userId,
          uploaderName: String(raw.uploaderName || ""),
          uploaderAvatarUrl: String(raw.uploaderAvatarUrl || ""),
          driveFileId: String(raw.driveFileId),
          driveFolderId: String(raw.driveFolderId || ""),
          fileName: String(raw.fileName || "photo.jpg"),
          mimeType: String(raw.mimeType || "image/jpeg"),
          sizeBytes: Number(raw.sizeBytes || 0),
          width: raw.width != null ? Number(raw.width) : null,
          height: raw.height != null ? Number(raw.height) : null,
          takenAt: raw.takenAt || null,
          exifLat: typeof raw.exifLat === "number" ? raw.exifLat : null,
          exifLng: typeof raw.exifLng === "number" ? raw.exifLng : null,
          cameraModel: String(raw.cameraModel || ""),
          matchSource: String(raw.matchSource || "unassigned"),
          burstGroupId: raw.burstGroupId || null,
          voterIds: Array.isArray(raw.voterIds) ? raw.voterIds : [],
          taggedUserIds: Array.isArray(raw.taggedUserIds) ? raw.taggedUserIds : [],
          isHidden: Boolean(raw.isHidden),
          caption: String(raw.caption || ""),
          createdAt: raw.createdAt || nowIso,
        };
        created.push(p);
        stmts.push(
          env.DB.prepare(
            `INSERT INTO trip_photos (
              id, trip_id, place_id, uploader_id, uploader_name, uploader_avatar_url,
              drive_file_id, drive_folder_id, file_name, mime_type, size_bytes,
              width, height, taken_at, exif_lat, exif_lng, camera_model,
              match_source, burst_group_id, voter_ids_json, tagged_user_ids_json,
              is_hidden, caption, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            p.id,
            p.tripId,
            p.placeId,
            p.uploaderId,
            p.uploaderName,
            p.uploaderAvatarUrl,
            p.driveFileId,
            p.driveFolderId,
            p.fileName,
            p.mimeType,
            p.sizeBytes,
            p.width,
            p.height,
            p.takenAt,
            p.exifLat,
            p.exifLng,
            p.cameraModel,
            p.matchSource,
            p.burstGroupId,
            JSON.stringify(p.voterIds),
            JSON.stringify(p.taggedUserIds),
            p.isHidden ? 1 : 0,
            p.caption,
            p.createdAt
          )
        );
      }
      if (stmts.length > 0) await env.DB.batch(stmts);
      return jsonResponse({ ok: true, photos: created });
    }

    if (request.method === "PATCH" && pathname === "/api/photos") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      const body = await request.json().catch(() => ({}));
      const photoId = String(body.photoId || "").trim();
      const userId = session.uid;
      if (!photoId) {
        return jsonResponse({ error: "Missing photoId" }, 400);
      }
      const row = await env.DB.prepare("SELECT * FROM trip_photos WHERE id = ?")
        .bind(photoId)
        .first();
      if (!row) return jsonResponse({ error: "Photo not found" }, 404);
      if (!(await isTripMemberInD1(env.DB, row.trip_id, userId))) {
        return jsonResponse({ error: "Forbidden" }, 403);
      }
      const next = mapD1PhotoRow(row);
      if (body.action === "vote") {
        const exists = next.voterIds.includes(userId);
        next.voterIds = exists
          ? next.voterIds.filter((id) => id !== userId)
          : [...next.voterIds, userId];
      } else if (body.action === "hide") {
        next.isHidden =
          typeof body.isHidden === "boolean" ? body.isHidden : !next.isHidden;
      } else if (body.action === "tag") {
        if (Array.isArray(body.taggedUserIds)) {
          next.taggedUserIds = body.taggedUserIds;
        } else if (body.targetUserId) {
          const exists = next.taggedUserIds.includes(body.targetUserId);
          next.taggedUserIds = exists
            ? next.taggedUserIds.filter((id) => id !== body.targetUserId)
            : [...next.taggedUserIds, body.targetUserId];
        }
      } else if (body.action === "assign_place") {
        next.placeId = body.placeId || null;
        next.matchSource = body.placeId ? "manual" : "unassigned";
      } else if (body.action === "caption") {
        next.caption = String(body.caption || "").slice(0, 300);
      }
      await env.DB.prepare(
        "UPDATE trip_photos SET place_id = ?, match_source = ?, voter_ids_json = ?, tagged_user_ids_json = ?, is_hidden = ?, caption = ? WHERE id = ?"
      )
        .bind(
          next.placeId,
          next.matchSource,
          JSON.stringify(next.voterIds),
          JSON.stringify(next.taggedUserIds),
          next.isHidden ? 1 : 0,
          next.caption || "",
          photoId
        )
        .run();
      return jsonResponse({ ok: true, photo: next });
    }

    if (request.method === "DELETE" && pathname === "/api/photos") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      const photoId = String(url.searchParams.get("photoId") || "").trim();
      const userId = session.uid;
      if (!photoId) {
        return jsonResponse({ error: "Missing photoId" }, 400);
      }
      const row = await env.DB.prepare("SELECT * FROM trip_photos WHERE id = ?")
        .bind(photoId)
        .first();
      if (!row) return jsonResponse({ error: "Photo not found" }, 404);
      const canDelete =
        row.uploader_id === userId ||
        (await isTripOwnerInD1(env.DB, row.trip_id, userId));
      if (!canDelete) return jsonResponse({ error: "Forbidden" }, 403);
      await env.DB.prepare("DELETE FROM trip_photos WHERE id = ?")
        .bind(photoId)
        .run();
      return jsonResponse({ ok: true });
    }

    if (request.method === "POST" && pathname === "/api/photos/share") {
      const session = await getVerifiedSession(request, env);
      if (!session) return jsonResponse({ error: "Unauthorized" }, 401);
      const body = await request.json().catch(() => ({}));
      const tripId = String(body.tripId || "").trim();
      const userId = session.uid;
      if (!tripId) {
        return jsonResponse({ error: "Missing tripId" }, 400);
      }
      if (!(await isTripOwnerInD1(env.DB, tripId, userId))) {
        return jsonResponse({ error: "Forbidden" }, 403);
      }
      const existing = await env.DB.prepare(
        "SELECT share_token, is_enabled, allow_download FROM trip_photo_shares WHERE trip_id = ?"
      )
        .bind(tripId)
        .first();
      let shareToken = existing?.share_token || "";
      if (!shareToken || body.regenerate) {
        const buf = crypto.getRandomValues(new Uint8Array(16));
        shareToken = Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
      }
      const isEnabled =
        typeof body.isEnabled === "boolean"
          ? body.isEnabled
          : existing
            ? Boolean(Number(existing.is_enabled || 0))
            : true;
      const allowDownload =
        typeof body.allowDownload === "boolean"
          ? body.allowDownload
          : existing
            ? Boolean(Number(existing.allow_download || 0))
            : false;
      const updatedAt = new Date().toISOString();
      await env.DB.prepare(
        "INSERT OR REPLACE INTO trip_photo_shares (trip_id, share_token, is_enabled, allow_download, created_by, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
      )
        .bind(
          tripId,
          shareToken,
          isEnabled ? 1 : 0,
          allowDownload ? 1 : 0,
          userId,
          updatedAt
        )
        .run();
      return jsonResponse({
        ok: true,
        share: { tripId, shareToken, isEnabled, allowDownload, updatedAt },
      });
    }

    if (request.method === "GET" && pathname === "/api/public/recap") {
      const token = String(url.searchParams.get("token") || "").trim();
      if (!token) return jsonResponse({ error: "Missing token" }, 400);
      const share = await env.DB.prepare(
        "SELECT trip_id, allow_download FROM trip_photo_shares WHERE share_token = ? AND is_enabled = 1"
      )
        .bind(token)
        .first();
      if (!share) {
        return jsonResponse({ error: "ไม่พบหน้าสรุปทริป หรือปิดการแชร์ไว้แล้ว" }, 404);
      }
      const tripRow = await env.DB.prepare(
        "SELECT id, title, description, start_date, end_date, cover_gif_url, countries_json FROM trips WHERE id = ?"
      )
        .bind(share.trip_id)
        .first();
      if (!tripRow) return jsonResponse({ error: "Trip not found" }, 404);

      const placesRes = await env.DB.prepare(
        "SELECT id, name, category, lat, lng, country_code, country_name, province_id, province_name, district_id, district_name, day_number, start_time, end_time, icon_url, custom_emoji FROM places WHERE trip_id = ?"
      )
        .bind(share.trip_id)
        .all();
      const photosRes = await env.DB.prepare(
        "SELECT id, place_id, file_name, width, height, taken_at, caption, voter_ids_json FROM trip_photos WHERE trip_id = ? AND is_hidden = 0 ORDER BY COALESCE(taken_at, created_at) ASC"
      )
        .bind(share.trip_id)
        .all();

      return jsonResponse({
        trip: {
          id: tripRow.id,
          title: tripRow.title,
          description: tripRow.description || "",
          startDate: tripRow.start_date,
          endDate: tripRow.end_date,
          coverGifUrl: tripRow.cover_gif_url || undefined,
          countries: JSON.parse(tripRow.countries_json || '["TH"]'),
        },
        places: (placesRes.results || []).map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          lat: Number(p.lat),
          lng: Number(p.lng),
          countryCode: p.country_code,
          countryName: p.country_name,
          provinceId: p.province_id,
          provinceName: p.province_name,
          districtId: p.district_id || undefined,
          districtName: p.district_name || undefined,
          dayNumber: p.day_number != null ? Number(p.day_number) : null,
          startTime: p.start_time || undefined,
          endTime: p.end_time || undefined,
          iconUrl: p.icon_url || undefined,
          customEmoji: p.custom_emoji || undefined,
        })),
        photos: (photosRes.results || []).map((ph) => ({
          id: ph.id,
          placeId: ph.place_id || null,
          fileName: ph.file_name,
          width: ph.width != null ? Number(ph.width) : undefined,
          height: ph.height != null ? Number(ph.height) : undefined,
          takenAt: ph.taken_at || null,
          caption: ph.caption || undefined,
          voterCount: JSON.parse(ph.voter_ids_json || "[]").length,
        })),
        allowDownload: Boolean(Number(share.allow_download || 0)),
      });
    }

    if (request.method === "GET" && pathname.startsWith("/api/drive-photo/")) {
      const photoId = decodeURIComponent(
        pathname.slice("/api/drive-photo/".length)
      ).trim();
      const shareToken = String(url.searchParams.get("shareToken") || "").trim();
      const size = String(url.searchParams.get("size") || "w800").trim();
      const isDownload = url.searchParams.get("download") === "1";

      const photo = await env.DB.prepare("SELECT * FROM trip_photos WHERE id = ?")
        .bind(photoId)
        .first();
      if (!photo) return jsonResponse({ error: "Photo not found" }, 404);

      let authorized = false;
      if (shareToken) {
        const share = await env.DB.prepare(
          "SELECT is_enabled, allow_download FROM trip_photo_shares WHERE trip_id = ? AND share_token = ?"
        )
          .bind(photo.trip_id, shareToken)
          .first();
        if (
          share &&
          Boolean(Number(share.is_enabled || 0)) &&
          !Boolean(Number(photo.is_hidden || 0)) &&
          (!isDownload || Boolean(Number(share.allow_download || 0)))
        ) {
          authorized = true;
        }
      }
      if (!authorized) {
        const session = await getVerifiedSession(request, env);
        if (session && (await isTripMemberInD1(env.DB, photo.trip_id, session.uid))) {
          authorized = true;
        }
      }
      if (!authorized) return jsonResponse({ error: "Forbidden" }, 403);

      // Edge CDN cache check for preview thumbnails (0 D1 storage used!)
      const edgeCache = caches.default;
      const widthParam = /^w\d{2,4}$/.test(size) ? size : "w800";
      const edgeKey = new Request(
        `https://puffytrip-internal/drive-preview/${encodeURIComponent(photo.drive_file_id)}/${widthParam}`
      );
      if (!isDownload) {
        const cachedImg = await edgeCache.match(edgeKey);
        if (cachedImg) {
          return new Response(cachedImg.body, cachedImg);
        }
      }

      if (!env.GOOGLE_CLIENT_SECRET || !env.TOKEN_ENCRYPTION_KEY) {
        return jsonResponse({ error: "DRIVE_FILE_UNAVAILABLE" }, 410);
      }
      const tokenRec = await env.DB.prepare(
        "SELECT encrypted_refresh_token, status FROM user_drive_tokens WHERE user_id = ?"
      )
        .bind(photo.uploader_id)
        .first();
      if (!tokenRec || tokenRec.status !== "connected") {
        return jsonResponse({ error: "DRIVE_FILE_UNAVAILABLE" }, 410);
      }

      try {
        const accessToken = await getCachedDriveAccessToken(
          env,
          photo.uploader_id,
          tokenRec.encrypted_refresh_token
        );

        if (isDownload) {
          const mediaRes = await fetch(
            `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
              photo.drive_file_id
            )}?alt=media`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
          if (!mediaRes.ok || !mediaRes.body) {
            return jsonResponse({ error: "DRIVE_FILE_UNAVAILABLE" }, 410);
          }
          const safeName = encodeURIComponent(photo.file_name || "photo.jpg");
          return new Response(mediaRes.body, {
            status: 200,
            headers: {
              "Content-Type": photo.mime_type || "application/octet-stream",
              "Content-Disposition": `attachment; filename*=UTF-8''${safeName}`,
              "Cache-Control": "private, max-age=300",
            },
          });
        }

        const metaRes = await fetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
            photo.drive_file_id
          )}?fields=thumbnailLink,mimeType`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (!metaRes.ok) {
          return jsonResponse({ error: "DRIVE_FILE_UNAVAILABLE" }, 410);
        }
        const meta = await metaRes.json();
        let upstream = null;
        if (meta.thumbnailLink) {
          const thumbUrl = meta.thumbnailLink.replace(/=s\d+.*$/, `=${widthParam}`);
          const r = await fetch(thumbUrl);
          if (r.ok) upstream = r;
        }
        if (!upstream) {
          const fb = await fetch(
            `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
              photo.drive_file_id
            )}?alt=media`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
          if (fb.ok) upstream = fb;
        }
        if (!upstream || !upstream.body) {
          return jsonResponse({ error: "DRIVE_FILE_UNAVAILABLE" }, 410);
        }
        const proxied = new Response(upstream.body, {
          status: 200,
          headers: {
            "Content-Type": upstream.headers.get("content-type") || "image/jpeg",
            "Cache-Control": "public, max-age=21600",
          },
        });
        ctx.waitUntil(edgeCache.put(edgeKey, proxied.clone()));
        return proxied;
      } catch {
        return jsonResponse({ error: "DRIVE_FILE_UNAVAILABLE" }, 410);
      }
    }

    // 1. Workers Static Assets (used when deployed via wrangler / CI)
    if (env.ASSETS) {
      let assetResp = await env.ASSETS.fetch(request);
      if (assetResp.status === 404 && pathname.startsWith("/join/")) {
        const fallbackUrl = new URL("/join/invite", url.origin);
        assetResp = await env.ASSETS.fetch(new Request(fallbackUrl, request));
      }
      if (assetResp.status === 404 && !pathname.includes(".")) {
        const htmlUrl = new URL(`${pathname.replace(/\/$/, "")}.html`, url.origin);
        const tryHtml = await env.ASSETS.fetch(new Request(htmlUrl, request));
        if (tryHtml.ok) return tryHtml;
      }
      if (assetResp.ok) return assetResp;
    }

    // 2. D1 Static Asset Store + Cloudflare Edge Cache (immutable assets only)
    if (request.method === "GET" && env.DB) {
      const isImmutablePath =
        pathname.startsWith("/_next/static/") || pathname.startsWith("/maps/");
      const cache = caches.default;
      if (isImmutablePath) {
        const cached = await cache.match(request);
        if (cached) return cached;
      }

      const d1Resp = await serveStaticFromD1(request, env, pathname);
      if (d1Resp) {
        if (isImmutablePath) {
          ctx.waitUntil(cache.put(request, d1Resp.clone()));
        }
        return d1Resp;
      }
    }

    return new Response("Not found", { status: 404 });
}

const worker = {
  async fetch(request, env, ctx) {
    try {
      const resp = await handleWorkerRequest(request, env, ctx);
      const pathname = new URL(request.url).pathname;
      if (pathname.startsWith("/api/") || request.method === "OPTIONS") {
        return withCorsHeaders(resp, request);
      }
      return resp;
    } catch (err) {
      return withCorsHeaders(
        jsonResponse(
          { ok: false, error: err instanceof Error ? err.message : String(err) },
          500
        ),
        request
      );
    }
  },
};

export default worker;
