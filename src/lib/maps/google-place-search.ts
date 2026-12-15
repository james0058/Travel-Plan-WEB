import { safeDecodeText } from "@/lib/utils/decode-text";
import type { PlaceCategory, PlaceSearchCandidate } from "@/types/trip";

export function decodeJsonEscapes(raw: string): string {
  return raw
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) =>
      String.fromCharCode(parseInt(hex, 16))
    )
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, "\\");
}

function cleanPlaceNameChars(raw: string): string {
  return raw.replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/\s+/g, " ").trim();
}

export function splitPlaceTitleAndAddress(rawTitle: string): {
  name: string;
  address: string;
} {
  const full = cleanPlaceNameChars(safeDecodeText(decodeJsonEscapes(rawTitle)));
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

export function mapRawCategoryToPlaceCategory(
  rawCat?: string
): PlaceCategory | undefined {
  const s = (rawCat || "").toLowerCase();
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
  if (/waterfall|park|mountain|beach|national_park|camp|nature|น้ำตก|อุทยาน|ภูเขา|ทะเล/.test(s)) {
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
  if (/viewpoint|scenic|observation|photo|จุดชมวิว|ถ่ายรูป/.test(s)) {
    return "photo";
  }
  if (/theme_park|zoo|aquarium|spa|onsen|amusement|สวนสนุก|กิจกรรม/.test(s)) {
    return "activity";
  }
  return undefined;
}

function normalizeThumbUrl(raw: string): string {
  const cleaned = raw.replace(/&amp;/g, "&").trim();
  if (!cleaned || cleaned.includes("default-user") || cleaned.includes("staticmap")) {
    return "";
  }
  if (/googleusercontent\.com|ggpht\.com/i.test(cleaned)) {
    return /=w\d+-h\d+[^=]*$/.test(cleaned)
      ? cleaned.replace(/=w\d+-h\d+[^=]*$/, "=w256-h256-p-k-no")
      : `${cleaned}=w256-h256-p-k-no`;
  }
  return cleaned;
}

async function fetchGooglePlacePhotoUrl(mapsUrl: string): Promise<string> {
  if (!mapsUrl) return "";
  // 1. Direct WhatsApp bot meta scrape
  try {
    const res = await fetch(mapsUrl, {
      redirect: "follow",
      signal: AbortSignal.timeout(3500),
      headers: {
        "User-Agent": "WhatsApp/2.23.20.0",
        "Accept-Language": "th,en;q=0.9",
      },
    });
    if (res.ok) {
      const html = await res.text();
      const m = html.match(
        /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i
      );
      const photo = normalizeThumbUrl(m?.[1] || m?.[2] || "");
      if (photo) return photo;
    }
  } catch {
    // Fallback to Microlink
  }

  // 2. Microlink fallback (reliable on Edge/Cloudflare IPs)
  try {
    const mlRes = await fetch(
      `https://api.microlink.io/?url=${encodeURIComponent(mapsUrl)}`,
      { signal: AbortSignal.timeout(3500), headers: { Accept: "application/json" } }
    );
    if (mlRes.ok) {
      const json = (await mlRes.json()) as { data?: { image?: { url?: string } } };
      return normalizeThumbUrl(json?.data?.image?.url || "");
    }
  } catch {
    // Ignore
  }
  return "";
}

async function fetchWikiBatchImages(
  lang: string,
  titles: string[]
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (titles.length === 0) return out;
  try {
    const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&redirects=1&titles=${encodeURIComponent(titles.join("|"))}&prop=pageimages&piprop=thumbnail&pithumbsize=240`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(3500),
      headers: { "User-Agent": "PuffyTripPlanner/1.0" },
    });
    if (!res.ok) return out;
    const data = (await res.json()) as {
      query?: {
        normalized?: Array<{ from: string; to: string }>;
        redirects?: Array<{ from: string; to: string }>;
        pages?: Record<string, { title?: string; thumbnail?: { source?: string } }>;
      };
    };
    const pages = Object.values(data.query?.pages || {});
    const byTitle = new Map<string, string>();
    for (const p of pages) {
      if (p.title && p.thumbnail?.source) {
        byTitle.set(p.title, p.thumbnail.source);
      }
    }
    const redirectMap = new Map<string, string>();
    for (const r of data.query?.redirects || []) redirectMap.set(r.from, r.to);
    const normMap = new Map<string, string>();
    for (const n of data.query?.normalized || []) normMap.set(n.from, n.to);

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

async function fetchWikiGeoThumb(lat: number, lng: number): Promise<string> {
  for (const lang of ["th", "en"]) {
    try {
      const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&generator=geosearch&ggscoord=${lat}|${lng}&ggsradius=700&ggslimit=1&prop=pageimages&piprop=thumbnail&pithumbsize=240`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(2500),
        headers: { "User-Agent": "PuffyTripPlanner/1.0" },
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        query?: { pages?: Record<string, { thumbnail?: { source?: string } }> };
      };
      const first = Object.values(json.query?.pages || {})[0];
      if (first?.thumbnail?.source) return first.thumbnail.source;
    } catch {
      // Try next lang
    }
  }
  return "";
}

export function parseEmbedPlaceDetails(
  html: string,
  fallbackCid?: string
): PlaceSearchCandidate | null {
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
  const gcidMatch = html.match(/"gcid:([^"]+)"/i);
  const cidMatch = html.match(/\[\["\d+","(\d+)"\]/);
  const cid = cidMatch?.[1] || fallbackCid || "";
  const rawTitle = titleMatch?.[1] || "";
  if (!rawTitle) return null;

  const { name, address } = splitPlaceTitleAndAddress(rawTitle);
  const gcid = gcidMatch?.[1] || "";

  return {
    id: cid || `${lat.toFixed(5)},${lng.toFixed(5)}`,
    name: name || rawTitle,
    address,
    lat,
    lng,
    category: mapRawCategoryToPlaceCategory(gcid),
    mapsUrl: cid
      ? `https://maps.google.com/?cid=${cid}`
      : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
    source: "google",
  };
}

interface InternalCandidate extends PlaceSearchCandidate {
  wikiTag?: string;
}

export async function searchPlacesByName(
  rawQuery: string
): Promise<PlaceSearchCandidate[]> {
  const query = cleanPlaceNameChars(rawQuery);
  if (query.length < 2) return [];

  const results: InternalCandidate[] = [];
  const seenKeys = new Set<string>();
  const pushCandidate = (item: InternalCandidate | null) => {
    if (!item || !item.name) return;
    const cleanName = cleanPlaceNameChars(item.name);
    if (!cleanName) return;
    const key = `${cleanName.toLowerCase()}@${item.lat.toFixed(2)},${item.lng.toFixed(2)}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    results.push({ ...item, name: cleanName });
  };

  // Layer 1: Google Maps search (extracts single hit, inline hits, or top CIDs -> 3KB embed)
  try {
    const tbmUrl = `https://www.google.com/search?tbm=map&hl=th&gl=th&q=${encodeURIComponent(query)}`;
    const tbmRes = await fetch(tbmUrl, {
      signal: AbortSignal.timeout(4500),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept-Language": "th,en;q=0.9",
        Cookie: "SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg; CONSENT=YES+cb",
      },
    });
    if (tbmRes.ok) {
      const body = await tbmRes.text();

      const inlineRe =
        /\[null,null,(-?\d{1,2}\.\d{4,}),(-?\d{1,3}\.\d{4,})\],"(0x[0-9a-f]+:0x[0-9a-f]+)","([^"]+)"(?:,null,\[([^\]]*)\])?/gi;
      let m: RegExpExecArray | null;
      while ((m = inlineRe.exec(body)) !== null && results.length < 6) {
        const lat = parseFloat(m[1]);
        const lng = parseFloat(m[2]);
        const hex = m[3].split(":")[1];
        const cid = hex ? BigInt(hex).toString() : "";
        const { name, address } = splitPlaceTitleAndAddress(m[4]);
        const catText = decodeJsonEscapes(m[5] || "");
        pushCandidate({
          id: cid || `${lat},${lng}`,
          name,
          address,
          lat,
          lng,
          category: mapRawCategoryToPlaceCategory(catText),
          mapsUrl: cid
            ? `https://maps.google.com/?cid=${cid}`
            : `https://www.google.com/maps/@${lat},${lng},16z`,
          source: "google",
        });
      }

      const pairRe =
        /"(0x[0-9a-f]+:0x[0-9a-f]+)",\[null,null,(-?\d{1,2}\.\d{4,}),(-?\d{1,3}\.\d{4,})\],"([^"]+)"/gi;
      while ((m = pairRe.exec(body)) !== null && results.length < 6) {
        const hex = m[1].split(":")[1];
        const cid = hex ? BigInt(hex).toString() : "";
        const lat = parseFloat(m[2]);
        const lng = parseFloat(m[3]);
        const { name, address } = splitPlaceTitleAndAddress(m[4]);
        pushCandidate({
          id: cid || `${lat},${lng}`,
          name,
          address,
          lat,
          lng,
          mapsUrl: cid
            ? `https://maps.google.com/?cid=${cid}`
            : `https://www.google.com/maps/@${lat},${lng},16z`,
          source: "google",
        });
      }

      if (results.length < 4) {
        const cidHexMatches = Array.from(
          body.matchAll(/\[null,null,"0x[0-9a-f]+:(0x[0-9a-f]+)"\]/gi)
        ).map((x) => x[1]);
        const uniqueCids = Array.from(
          new Set(
            cidHexMatches
              .map((h) => {
                try {
                  return BigInt(h).toString();
                } catch {
                  return "";
                }
              })
              .filter(Boolean)
          )
        ).slice(0, 6);

        if (uniqueCids.length > 0) {
          const resolved = await Promise.all(
            uniqueCids.map(async (cidDec) => {
              try {
                const er = await fetch(
                  `https://maps.google.com/maps?cid=${cidDec}&output=embed&hl=th`,
                  {
                    signal: AbortSignal.timeout(4000),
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
          for (const item of resolved) pushCandidate(item);
        }
      }
    }
  } catch {
    // Fall through to Google Embed / Wikipedia / OSM
  }

  // Layer 2: Google Embed (reliable on Cloudflare Edge IPs) + Wikipedia Landmark search + Photon & Nominatim
  if (results.length < 3) {
    const [embedHit, wikiLandmarks, photonList, nomList] = await Promise.all([
      fetch(
        `https://maps.google.com/maps?q=${encodeURIComponent(query)}&output=embed&hl=th`,
        {
          signal: AbortSignal.timeout(4000),
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            "Accept-Language": "th,en;q=0.9",
          },
        }
      )
        .then(async (r) => (r.ok ? parseEmbedPlaceDetails(await r.text()) : null))
        .catch(() => null),
      fetch(
        `https://th.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=4&prop=coordinates|pageimages|description&piprop=thumbnail&pithumbsize=240`,
        {
          signal: AbortSignal.timeout(3500),
          headers: { "User-Agent": "PuffyTripPlanner/1.0" },
        }
      )
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(`https://photon.komoot.io/api/?limit=6&q=${encodeURIComponent(query)}`, {
        signal: AbortSignal.timeout(3500),
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=1&extratags=1&accept-language=th,ja,en&q=${encodeURIComponent(query)}`,
        {
          signal: AbortSignal.timeout(4000),
          headers: { "User-Agent": "PuffyTripPlanner/1.0" },
        }
      )
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]);

    pushCandidate(embedHit);

    // Prepend geotagged Thai Wikipedia landmarks (catches famous parks/temples like "เขาใหญ่" cleanly with photos!)
    const wikiPages = Object.values(
      (wikiLandmarks?.query?.pages || {}) as Record<
        string,
        {
          pageid?: number;
          title?: string;
          description?: string;
          coordinates?: Array<{ lat: number; lon: number }>;
          thumbnail?: { source?: string };
        }
      >
    );
    for (const wp of wikiPages) {
      if (results.length >= 6) break;
      const coord = wp.coordinates?.[0];
      if (!wp.title || !coord) continue;
      pushCandidate({
        id: `wiki_${wp.pageid || wp.title}`,
        name: wp.title,
        address: wp.description || "สถานที่บน Wikipedia",
        lat: coord.lat,
        lng: coord.lon,
        category: mapRawCategoryToPlaceCategory(`${wp.title} ${wp.description || ""}`),
        photoUrl: wp.thumbnail?.source,
        mapsUrl: `https://www.google.com/maps/search/?api=1&query=${coord.lat},${coord.lon}`,
        source: "osm",
      });
    }

    if (photonList?.features && Array.isArray(photonList.features)) {
      for (const f of photonList.features) {
        if (results.length >= 8) break;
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
          mapsUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
          source: "osm",
        });
      }
    }

    if (Array.isArray(nomList)) {
      for (const n of nomList) {
        if (results.length >= 8) break;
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
          mapsUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
          source: "osm",
        });
      }
    }
  }

  const sliced = results.slice(0, 7);

  // Layer 3: Enrich real place thumbnails in parallel (Google Maps CIDs + Wiki tags + Wiki GeoSearch)
  const wikiByLang = new Map<string, string[]>();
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

  const wikiImageLookup = new Map<string, string>();
  const wikiPromises = Array.from(wikiByLang.entries()).map(async ([lang, titles]) => {
    const m = await fetchWikiBatchImages(lang, titles);
    m.forEach((v, k) => wikiImageLookup.set(k, v));
  });

  const googlePhotoPromises = sliced
    .filter((item) => item.source === "google" && !item.photoUrl)
    .slice(0, 5)
    .map(async (item) => {
      const url = await fetchGooglePlacePhotoUrl(item.mapsUrl);
      if (url) item.photoUrl = url;
    });

  await Promise.all([...wikiPromises, ...googlePhotoPromises]);

  for (const item of sliced) {
    if (!item.photoUrl && item.wikiTag) {
      const found = wikiImageLookup.get(item.wikiTag);
      if (found) item.photoUrl = found;
    }
  }

  // Fallback Wikipedia GeoSearch thumbnail for top OSM results that still don't have a photo
  await Promise.all(
    sliced
      .filter((item) => !item.photoUrl)
      .slice(0, 4)
      .map(async (item) => {
        const thumb = await fetchWikiGeoThumb(item.lat, item.lng);
        if (thumb) item.photoUrl = thumb;
      })
  );

  return sliced.map((item) => {
    const { wikiTag, ...clean } = item;
    void wikiTag;
    return clean;
  });
}
