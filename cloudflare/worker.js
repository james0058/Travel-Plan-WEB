const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, PUT, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const CHUNK_CHAR_LIMIT = 700000;

let cachedThCatalog = null;
let cachedJpCatalog = null;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS_HEADERS,
    },
  });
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
  const qMatch = trimmed.match(/(?:q|ll|center)=(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (qMatch) {
    return {
      lat: parseFloat(qMatch[1]),
      lng: parseFloat(qMatch[2]),
      suggestedName,
    };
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
  try {
    const res = await fetch(
      `https://api.microlink.io/?url=${encodeURIComponent(targetUrl)}`,
      { headers: { Accept: "application/json" } }
    );
    if (!res.ok) return "";
    const json = await res.json();
    return normalizePhotoUrl(json?.data?.image?.url || "");
  } catch {
    return "";
  }
}

async function fetchImageAsDataUrl(imageUrl) {
  if (!imageUrl) return undefined;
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
  let current = startUrl;
  const headers = {
    "User-Agent": userAgent,
    "Accept-Language": "th,en;q=0.9",
    Cookie: "SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg; CONSENT=YES+cb",
  };
  for (let hop = 0; hop < 6; hop++) {
    const res = await fetch(current, { method: "GET", redirect: "manual", headers });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) break;
      current = new URL(loc, current).toString();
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
    if (!ogImageUrl) {
      const retry = await fetchWithBotRedirects(finalUrl || url, "facebookexternalhit/1.1");
      if (retry.finalUrl && !retry.finalUrl.includes("/sorry")) {
        finalUrl = retry.finalUrl;
      }
      ogImageUrl = extractOgImageUrl(retry.html);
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
    };
  } catch {
    return { resolvedUrl: url, ogImageUrl: "" };
  }
}

async function handleResolveMapLink(request, env) {
  const body = await request.json().catch(() => ({}));
  const rawInput = String(body.input || "").trim();
  if (!rawInput) {
    return jsonResponse({ error: "กรุณาวางลิงก์ Google Maps หรือพิกัด Lat, Lng" }, 400);
  }

  let resolvedUrl = rawInput;
  let ogImageUrl = "";
  if (/^https?:\/\/([^/]*\.)?(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs|google\.com\/maps)/i.test(rawInput)) {
    const expanded = await expandMapUrlWithMeta(rawInput);
    resolvedUrl = expanded.resolvedUrl;
    ogImageUrl = expanded.ogImageUrl;
  }

  const coords = extractLatLngFromString(resolvedUrl) || extractLatLngFromString(rawInput);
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
  let osmName = coords.suggestedName || "";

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

  if (Array.isArray(state.activityLogs)) {
    stmts.push(db.prepare("DELETE FROM activity_logs"));
    for (const log of state.activityLogs.slice(0, 200)) {
      stmts.push(
        db
          .prepare(
            "INSERT INTO activity_logs (id, action, actor_email, actor_name, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)"
          )
          .bind(
            String(log.id || ""),
            String(log.action || "login"),
            String(log.actorEmail || ""),
            String(log.actorName || ""),
            String(log.detail || ""),
            String(log.createdAt || "")
          )
      );
    }
  }

  if (stmts.length > 0) {
    await db.batch(stmts);
  }
}

async function serveStaticFromD1(request, env, pathname) {
  const candidates = [];
  if (pathname === "/" || pathname === "") {
    candidates.push("/index.html");
  } else if (pathname.startsWith("/join/") && !pathname.includes(".")) {
    candidates.push(`${pathname.replace(/\/$/, "")}.html`, "/join/invite.html");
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

async function handlePushSubscribe(request, env) {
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
      String(body.userId || ""),
      String(body.userEmail || "").toLowerCase(),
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

const worker = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (pathname === "/health") {
      return new Response("ok\n", {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }

    if (pathname === "/api/health") {
      const [res, weddingRes, stockRes] = await Promise.all([
        env.DB.prepare(
          `SELECT
            (SELECT revision FROM app_state WHERE id = 'main') AS revision,
            (SELECT updated_at FROM app_state WHERE id = 'main') AS updated_at,
            COALESCE((SELECT LENGTH(state_json) FROM app_state WHERE id = 'main'), 0) AS state_bytes,
            (SELECT COUNT(*) FROM media_files) AS media_count,
            COALESCE((SELECT SUM(size_bytes) FROM media_files), 0) AS media_bytes,
            (SELECT COUNT(*) FROM static_assets) AS static_count,
            COALESCE((SELECT SUM(LENGTH(data_b64)) FROM static_assets), 0) AS static_b64_bytes`
        ).all(),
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
      ]);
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
        storage: {
          usedBytes: puffytripBytes,
          totalUsedBytes,
          limitBytes,
          perDbLimitBytes,
          databases,
          breakdown: {
            appStateBytes: Number(row?.state_bytes || 0),
            mediaBytes: Number(row?.media_bytes || 0),
            mediaCount: Number(row?.media_count || 0),
            staticBytes: Number(row?.static_b64_bytes || 0),
            staticCount: Number(row?.static_count || 0),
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

    if (request.method === "POST" && pathname === "/api/resolve-map-link") {
      return handleResolveMapLink(request, env);
    }

    if (request.method === "GET" && pathname === "/api/push/config") {
      const publicKey = env.VAPID_PUBLIC_KEY || "";
      return jsonResponse({ enabled: Boolean(publicKey && env.VAPID_PRIVATE_JWK), publicKey });
    }

    if (request.method === "POST" && pathname === "/api/push/subscribe") {
      return handlePushSubscribe(request, env);
    }

    if (request.method === "DELETE" && pathname === "/api/push/subscribe") {
      const body = await request.json().catch(() => ({}));
      const ep = String(body.endpoint || "").trim();
      if (ep) {
        await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").bind(ep).run();
      }
      return jsonResponse({ ok: true });
    }

    if (request.method === "POST" && pathname === "/api/push/test") {
      if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_JWK) {
        return jsonResponse({ ok: false, sent: 0 });
      }
      const body = await request.json().catch(() => ({}));
      const ep = String(body.endpoint || "").trim();
      const uid = String(body.userId || "").trim();
      const email = String(body.userEmail || "").trim().toLowerCase();
      let rows = [];
      if (ep) {
        const res = await env.DB.prepare(
          "SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE endpoint = ?"
        )
          .bind(ep)
          .all();
        rows = res?.results || [];
      } else if (uid || email) {
        const res = await env.DB.prepare(
          "SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ? OR LOWER(user_email) = ?"
        )
          .bind(uid, email)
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
      return jsonResponse({ ok: true, count: items.length });
    }

    if (request.method === "GET" && pathname === "/api/state") {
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
      const nextRevision = (existing ? Number(existing.revision) : 0) + 1;
      const updatedAt = new Date().toISOString();

      await env.DB.prepare(
        "INSERT OR REPLACE INTO app_state (id, revision, updated_at, state_json) VALUES (?, ?, ?, ?)"
      )
        .bind("main", nextRevision, updatedAt, JSON.stringify(body.state))
        .run();

      await mirrorStateTablesInD1(env.DB, body.state);

      if (prevState) {
        ctx.waitUntil(
          dispatchPushForStateDiffInD1(env.DB, prevState, body.state, env).catch(() => {})
        );
      }

      return jsonResponse({ ok: true, revision: nextRevision, updatedAt });
    }

    if (request.method === "POST" && pathname === "/api/media") {
      const body = await request.json().catch(() => ({}));
      const rawB64 = String(body.dataBase64 || "").replace(/^data:[^;]+;base64,/, "");
      if (!rawB64) return jsonResponse({ error: "Missing media data" }, 400);
      const filename = `${Date.now()}_${String(body.filename || "media.bin").replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const mimeType = String(body.mimeType || "application/octet-stream");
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
        },
      });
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
  },
};

export default worker;
