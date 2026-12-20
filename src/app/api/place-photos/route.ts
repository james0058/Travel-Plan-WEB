import { NextResponse, connection } from "next/server";
import { getVerifiedSessionFromRequest } from "@/lib/auth/session";
import { logBlockedRequest } from "@/lib/security/access-logger";

function normalizeGooglePhotoUrl(raw: string): string {
  const cleaned = raw.replace(/&amp;/g, "&").trim();
  if (!cleaned || cleaned.includes("default-user") || cleaned.includes("photo.jpg")) {
    return "";
  }
  const base = cleaned.replace(/=[whs]\d+[^"'\s\\]*$/i, "");
  return `${base}=w900-h600-k-no`;
}

function extractGoogleMapsPhotos(html: string): string[] {
  if (!html) return [];
  const unescaped = html
    .replace(/\\u003d/gi, "=")
    .replace(/\\u0026/gi, "&")
    .replace(/\\\//g, "/");

  const results: string[] = [];
  const seen = new Set<string>();

  const pushUrl = (raw: string) => {
    const normalized = normalizeGooglePhotoUrl(raw);
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    results.push(normalized);
  };

  const ogMatch = unescaped.match(
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i
  );
  const ogUrl = (ogMatch?.[1] || ogMatch?.[2] || "").trim();
  if (ogUrl && /googleusercontent\.com|ggpht\.com/i.test(ogUrl)) {
    pushUrl(ogUrl);
  }

  const photoRegex =
    /https:\/\/lh[0-9]\.googleusercontent\.com\/(?:p|gps-cs-s|gps-proxy)\/[A-Za-z0-9_-]+(?:=[A-Za-z0-9_-]+)?/g;
  const matches = unescaped.match(photoRegex) || [];
  for (const m of matches) {
    pushUrl(m);
    if (results.length >= 6) break;
  }

  return results.slice(0, 6);
}

async function fetchMapsHtml(url: string): Promise<string> {
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(5500),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept-Language": "th,en;q=0.9",
      },
    });
    if (!res.ok) return "";
    return await res.text();
  } catch {
    return "";
  }
}

export async function GET(request: Request) {
  await connection();
  const session = getVerifiedSessionFromRequest(request);
  if (!session) {
    await logBlockedRequest(request, 401, "Unauthenticated place-photos read");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const mapsUrl = String(searchParams.get("mapsUrl") || "").trim();
  const name = String(searchParams.get("name") || "").trim();
  const province = String(searchParams.get("province") || "").trim();

  const photos: string[] = [];
  const seen = new Set<string>();
  const merge = (list: string[]) => {
    for (const url of list) {
      if (seen.has(url)) continue;
      seen.add(url);
      photos.push(url);
      if (photos.length >= 6) break;
    }
  };

  if (/^https?:\/\//i.test(mapsUrl)) {
    const html = await fetchMapsHtml(mapsUrl);
    merge(extractGoogleMapsPhotos(html));
  }

  if (photos.length < 2 && name) {
    const query = [name, province].filter(Boolean).join(" ");
    const searchUrl = `https://www.google.com/maps/search/${encodeURIComponent(query)}`;
    const html = await fetchMapsHtml(searchUrl);
    merge(extractGoogleMapsPhotos(html));
  }

  return NextResponse.json(
    { photos },
    { headers: { "Cache-Control": "private, max-age=1800" } }
  );
}
