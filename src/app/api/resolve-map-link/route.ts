import { NextResponse } from "next/server";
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

  // 4. ?q=LAT,LNG or ?ll=LAT,LNG or center=LAT,LNG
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
}> {
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(6000),
      headers: {
        "User-Agent": "WhatsApp/2.23.20.0",
      },
    });
    const html = await res.text();
    const ogImageUrl = extractOgImageUrl(html);
    if (res.url && res.url !== url) {
      return { resolvedUrl: unwrapGoogleRedirect(res.url), ogImageUrl };
    }
    const ogMatch = html.match(/https:\/\/www\.google\.com\/maps[^"'\s<>]+/);
    return {
      resolvedUrl: unwrapGoogleRedirect(ogMatch ? ogMatch[0] : res.url || url),
      ogImageUrl,
    };
  } catch {
    return { resolvedUrl: url, ogImageUrl: "" };
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { input?: string };
    const rawInput = body.input?.trim();
    if (!rawInput) {
      return NextResponse.json(
        { error: "กรุณาวางลิงก์ Google Maps หรือพิกัด Lat, Lng" },
        { status: 400 }
      );
    }

    let resolvedUrl = rawInput;
    let ogImageUrl = "";
    if (/^https?:\/\/([^/]*\.)?(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs|google\.com\/maps)/i.test(rawInput)) {
      const expanded = await expandMapUrlWithMeta(rawInput);
      resolvedUrl = expanded.resolvedUrl;
      ogImageUrl = expanded.ogImageUrl;
    }

    const coords = extractLatLngFromString(resolvedUrl) ?? extractLatLngFromString(rawInput);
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
    let osmName = coords.suggestedName || "";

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
