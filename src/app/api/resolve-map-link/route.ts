import { NextResponse } from "next/server";
import { getVerifiedSessionFromRequest } from "@/lib/auth/session";
import {
  logBlockedRequest,
  recordRequestTrace,
} from "@/lib/security/access-logger";
import {
  findNearestThDistrict,
  JP_PREFECTURES,
  matchJpDistrictByName,
  matchJpPrefectureByName,
  matchThProvinceByName,
  TH_DISTRICTS,
  TH_PROVINCES,
} from "@/lib/maps/catalog-helpers";
import { safeDecodeText } from "@/lib/utils/decode-text";

function unwrapGoogleRedirect(rawUrl: string): string {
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

function extractLatLngFromString(input: string): {
  lat: number;
  lng: number;
  suggestedName?: string;
} | null {
  const trimmed = unwrapGoogleRedirect(input.trim());

  // 1. Direct coordinates: "18.7883, 98.9853" or "18.7883 98.9853"
  const directMatch = trimmed.match(
    /^(-?\d{1,2}\.\d+)\s*[,\s]\s*(-?\d{1,3}\.\d+)$/
  );
  if (directMatch) {
    return {
      lat: parseFloat(directMatch[1]),
      lng: parseFloat(directMatch[2]),
    };
  }

  let suggestedName: string | undefined;
  const placeMatch = trimmed.match(/\/maps\/place\/([^/@?&]+)/);
  if (placeMatch) {
    suggestedName = safeDecodeText(placeMatch[1]);
  }

  // 2. !3dLAT!4dLNG (exact pin coordinates in Google Maps URLs)
  const pinMatch = trimmed.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (pinMatch) {
    return {
      lat: parseFloat(pinMatch[1]),
      lng: parseFloat(pinMatch[2]),
      suggestedName,
    };
  }

  // 3. @LAT,LNG in URL
  const atMatch = trimmed.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) {
    return {
      lat: parseFloat(atMatch[1]),
      lng: parseFloat(atMatch[2]),
      suggestedName,
    };
  }

  // 4. ?q=LAT,LNG or ?ll=LAT,LNG or center=LAT,LNG (including %2C, +, loc:)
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

function cleanGoogleTitle(rawTitle: string): string {
  const text = safeDecodeText(rawTitle).replace(/\s+/g, " ").trim();
  if (!text || /^google\s*maps$/i.test(text)) return "";
  return text.split(/\s+·\s+/)[0].trim();
}

function extractOgTitle(html: string): string {
  const m = html.match(
    /<meta[^>]+(?:property|name|itemprop)=["'](?:og:title|name)["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name|itemprop)=["'](?:og:title|name)["']/i
  );
  return cleanGoogleTitle(m?.[1] || m?.[2] || "");
}

function parseUrlInputAndHint(rawInput: string): {
  targetInput: string;
  pastedNameHint: string;
  isMapUrl: boolean;
} {
  const urlMatch = rawInput.match(/https?:\/\/[^\s<>'"]+/i);
  if (!urlMatch) {
    return { targetInput: rawInput, pastedNameHint: "", isMapUrl: false };
  }
  const mapUrl = urlMatch[0];
  const beforeUrl = rawInput.slice(0, urlMatch.index).trim();
  const pastedNameHint = beforeUrl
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

function extractPlaceNameFromQ(qParam: string): string {
  const clean = safeDecodeText(qParam).replace(/\s+/g, " ").trim();
  if (!clean) return "";
  // Strip house/street number & Thai/JP admin suffix to keep clean venue title
  const cut = clean.split(
    /\s+(?:\d+[/-]?\d*\s*(?:หมู่|ซ\.|ซอย|ถ\.|ถนน|ตรอก|ต\.|ตำบล|แขวง|อ\.|อำเภอ|เขต|จ\.|จังหวัด)|(?:หมู่บ้าน|ซอย|ถนน|ตรอก|ตำบล|แขวง|อำเภอ|เขต|จังหวัด)\s*|〒|\d{5}$)/
  )[0];
  return (cut || "").replace(/[,\s-]+$/, "").trim();
}

function parseEmbedCoords(html: string): { lat: number; lng: number } | null {
  // Primary pin array in initEmbed: [[[scale, lng, lat],[0,0,0],null,zoom]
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
  // Fallback E7 integer pair in entity payload: [149840540,1020852577]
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

async function resolveCoordsByQueryFallback(
  resolvedUrl: string,
  ogTitle: string,
  pastedNameHint: string
): Promise<{ lat: number; lng: number; suggestedName?: string } | null> {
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

  // Layer 0: Lightweight Google Maps Embed endpoint (works cleanly on Edge/Cloudflare IPs)
  const embedTargets: string[] = [];
  if (cidParam) {
    embedTargets.push(`https://maps.google.com/maps?cid=${encodeURIComponent(cidParam)}&output=embed&hl=th`);
  }
  if (qParam) {
    embedTargets.push(`https://maps.google.com/maps?q=${encodeURIComponent(qParam)}&output=embed&hl=th`);
  }
  for (const embedUrl of embedTargets) {
    try {
      const embedRes = await fetch(embedUrl, {
        signal: AbortSignal.timeout(4500),
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept-Language": "th,en;q=0.9",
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
        signal: AbortSignal.timeout(5500),
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept-Language": "th,en;q=0.9",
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
      // Try next fallback query
    }
  }

  // Last-resort Nominatim area/name lookup (handles full queries or Thai admin suffix)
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
        {
          signal: AbortSignal.timeout(4500),
          headers: { "User-Agent": "PuffyTripPlanner/1.0" },
        }
      );
      if (nomRes.ok) {
        const items = (await nomRes.json()) as Array<{ lat?: string; lon?: string }>;
        if (items[0]?.lat && items[0]?.lon) {
          return {
            lat: parseFloat(items[0].lat),
            lng: parseFloat(items[0].lon),
            suggestedName: preferredName,
          };
        }
      }
    } catch {
      // Continue
    }
  }

  return null;
}

function extractOgImageUrl(html: string): string {
  const m = html.match(
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i
  );
  const raw = (m?.[1] || m?.[2] || "").replace(/&amp;/g, "&").trim();
  if (!raw || raw.includes("default-user")) return "";
  if (/googleusercontent\.com|ggpht\.com/i.test(raw)) {
    return /=w\d+-h\d+[^=]*$/.test(raw)
      ? raw.replace(/=w\d+-h\d+[^=]*$/, "=w256-h256-p-k-no")
      : `${raw}=w256-h256-p-k-no`;
  }
  return raw;
}

async function fetchImageAsDataUrl(imageUrl: string): Promise<string | undefined> {
  if (!imageUrl) return undefined;
  try {
    const res = await fetch(imageUrl, {
      signal: AbortSignal.timeout(4500),
      headers: { "User-Agent": "WhatsApp/2.23.20.0" },
    });
    if (!res.ok) return undefined;
    const contentType = res.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) return undefined;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > 800_000) return undefined;
    return `data:${contentType};base64,${buf.toString("base64")}`;
  } catch {
    return undefined;
  }
}

async function expandMapUrlWithMeta(url: string): Promise<{
  resolvedUrl: string;
  ogImageUrl: string;
  ogTitle: string;
}> {
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(6000),
      headers: {
        "User-Agent": "WhatsApp/2.23.20.0",
        "Accept-Language": "th,en;q=0.9",
      },
    });
    const html = await res.text();
    const ogImageUrl = extractOgImageUrl(html);
    const ogTitle = extractOgTitle(html);
    if (res.url && res.url !== url) {
      return { resolvedUrl: unwrapGoogleRedirect(res.url), ogImageUrl, ogTitle };
    }
    const ogMatch = html.match(/https:\/\/www\.google\.com\/maps[^"'\s<>]+/);
    return {
      resolvedUrl: unwrapGoogleRedirect(ogMatch ? ogMatch[0] : res.url || url),
      ogImageUrl,
      ogTitle,
    };
  } catch {
    return { resolvedUrl: url, ogImageUrl: "", ogTitle: "" };
  }
}

export async function POST(req: Request) {
  const session = getVerifiedSessionFromRequest(req);
  if (!session) {
    await logBlockedRequest(req, 401, "Unauthenticated resolve-map-link");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  void recordRequestTrace({
    request: req,
    session,
    action: "api_access",
    statusCode: 200,
    writeActivityRow: false,
    traceMinIntervalMs: 30_000,
  });
  try {
    const body = (await req.json()) as {
      input?: string;
      preferredName?: string;
      previewSourceUrl?: string;
      previewPhotoUrl?: string;
    };
    const rawInput = body.input?.trim();
    const preferredNameArg = body.preferredName?.trim() || "";
    const previewSourceUrl = body.previewSourceUrl?.trim() || "";
    const previewPhotoUrl = body.previewPhotoUrl?.trim() || "";
    if (!rawInput) {
      return NextResponse.json(
        { error: "กรุณาวางลิงก์ Google Maps หรือพิกัด Lat, Lng" },
        { status: 400 }
      );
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
      extractLatLngFromString(resolvedUrl) ??
      extractLatLngFromString(targetInput) ??
      extractLatLngFromString(rawInput);

    const coords =
      directCoords ??
      (isMapUrl
        ? await resolveCoordsByQueryFallback(resolvedUrl, ogTitle, pastedNameHint)
        : null);

    if (!coords) {
      return NextResponse.json(
        {
          error:
            "ไม่พบพิกัดในลิงก์นี้ ลองเปิดใน Google Maps แล้วคัดลอกลิงก์เต็มหรือตัวเลขพิกัด (เช่น 18.7883, 98.9853)",
        },
        { status: 422 }
      );
    }

    const suggestedPhotoDataUrl = ogImageUrl
      ? await fetchImageAsDataUrl(ogImageUrl)
      : undefined;

    const { lat, lng } = coords;
    let countryCode = "OTHER";
    let countryName = "Other";
    let provinceId = "";
    let provinceName = "";
    let districtId = "";
    let districtName = "";
    let osmName = preferredNameArg || coords.suggestedName || ogTitle || pastedNameHint || "";

    try {
      const osmUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=th,ja,en`;
      const osmRes = await fetch(osmUrl, {
        signal: AbortSignal.timeout(5000),
        headers: { "User-Agent": "PuffyTripPlanner/1.0" },
      });
      if (osmRes.ok) {
        const data = (await osmRes.json()) as {
          name?: string;
          display_name?: string;
          address?: Record<string, string>;
        };
        const addr = data.address ?? {};
        countryCode = (addr.country_code || "OTHER").toUpperCase();
        countryName = addr.country || countryCode;
        if (!osmName && data.name) osmName = data.name;
        if (!osmName && data.display_name) {
          osmName = String(data.display_name).split(",")[0].trim();
        }

        if (countryCode === "TH") {
          const iso = addr["ISO3166-2-lvl4"] || "";
          const isoProvCode = iso.startsWith("TH-") ? iso.slice(3) : "";
          const provCandidate = addr.province || addr.state || addr.city || "";
          const matchedProv =
            (isoProvCode
              ? TH_PROVINCES.find((p) => p.code === isoProvCode)
              : undefined) || matchThProvinceByName(provCandidate);
          const distCandidate =
            addr.county || addr.city_district || addr.district || addr.suburb || "";
          if (matchedProv) {
            provinceId = matchedProv.code;
            provinceName = matchedProv.th;
            const cleanDist = distCandidate.replace(/อำเภอ|เขต|อ\./g, "").trim();
            const matchedDist = TH_DISTRICTS.find(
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
            const nearest = findNearestThDistrict(lat, lng);
            provinceId = provinceId || nearest.province.code;
            provinceName = provinceName || nearest.province.th;
            districtId = districtId || nearest.district.code;
            districtName = districtName || nearest.district.th;
          }
        } else if (countryCode === "JP") {
          const iso = addr["ISO3166-2-lvl4"] || "";
          const isoPrefCode = iso.startsWith("JP-")
            ? iso.slice(3).padStart(2, "0")
            : "";
          const prefCandidate = addr.province || addr.state || addr.city || "";
          const matchedPref =
            (isoPrefCode
              ? JP_PREFECTURES.find((p) => p.code === isoPrefCode)
              : undefined) || matchJpPrefectureByName(prefCandidate);
          if (matchedPref) {
            provinceId = matchedPref.code;
            provinceName = `${matchedPref.en} (${matchedPref.ja})`;
            let cityCandidate =
              addr.city || addr.ward || addr.town || addr.village || addr.county || "";
            let matchedDist = matchJpDistrictByName(matchedPref.code, cityCandidate);
            if (!matchedDist) {
              try {
                const jaRes = await fetch(
                  `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=ja`,
                  {
                    signal: AbortSignal.timeout(4000),
                    headers: { "User-Agent": "PuffyTripPlanner/1.0" },
                  }
                );
                if (jaRes.ok) {
                  const jaData = (await jaRes.json()) as {
                    address?: Record<string, string>;
                  };
                  const jaAddr = jaData.address ?? {};
                  cityCandidate =
                    jaAddr.city ||
                    jaAddr.ward ||
                    jaAddr.town ||
                    jaAddr.village ||
                    jaAddr.county ||
                    cityCandidate;
                  matchedDist = matchJpDistrictByName(matchedPref.code, cityCandidate);
                }
              } catch {
                // ignore secondary lookup failure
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
      // Fallback by bounding box if OSM is unreachable
    }

    // Bounding box fallback for Thailand if OSM failed
    if (
      countryCode === "OTHER" &&
      lat >= 5.5 &&
      lat <= 20.6 &&
      lng >= 97.3 &&
      lng <= 105.7
    ) {
      countryCode = "TH";
      countryName = "Thailand";
      const nearest = findNearestThDistrict(lat, lng);
      provinceId = nearest.province.code;
      provinceName = nearest.province.th;
      districtId = nearest.district.code;
      districtName = nearest.district.th;
    }

    // Ensure provinceName is populated for TH
    if (countryCode === "TH" && provinceId && !provinceName) {
      provinceName = TH_PROVINCES.find((p) => p.code === provinceId)?.th || "";
    }

    return NextResponse.json({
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
    });
  } catch {
    return NextResponse.json(
      { error: "เกิดข้อผิดพลาดในการแปลงลิงก์แผนที่" },
      { status: 500 }
    );
  }
}
