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

function stripLeadingPlusCode(raw: string): string {
  return raw.replace(/^[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,4}\s+/i, "").trim();
}

export function splitPlaceTitleAndAddress(rawTitle: string): {
  name: string;
  address: string;
} {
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

function buildOfficialMapsUrl(params: {
  name: string;
  lat: number;
  lng: number;
  placeId?: string;
  cid?: string;
}): string {
  if (params.placeId) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(params.name)}&query_place_id=${encodeURIComponent(params.placeId)}`;
  }
  if (params.cid) {
    return `https://maps.google.com/?cid=${encodeURIComponent(params.cid)}`;
  }
  if (params.name && params.name.trim().length >= 2) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(params.name.trim())}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${params.lat},${params.lng}`;
}

function buildBingThumbFallback(name: string, address?: string): string {
  const cleanName = stripLeadingPlusCode(cleanPlaceNameChars(name))
    .replace(/\s+\d+$/, "")
    .trim();
  const provHint = address?.match(/(จังหวัด[^\s,]+|นครราชสีมา|เชียงใหม่|กรุงเทพ[^\s,]*|Tokyo|Kyoto|Osaka)/)?.[1] || "";
  const q = [cleanName, provHint].filter(Boolean).join(" ").trim();
  if (!q) return "";
  return `https://tse2.mm.bing.net/th?q=${encodeURIComponent(q)}&w=240&h=240&c=7&rs=1&p=0`;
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
  try {
    const res = await fetch(mapsUrl, {
      redirect: "follow",
      signal: AbortSignal.timeout(3000),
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

interface InternalCandidate extends PlaceSearchCandidate {
  cid?: string;
  placeId?: string;
  wikiTag?: string;
}

export function parseEmbedPlaceDetails(
  html: string,
  fallbackCid?: string,
  fallbackNameHint?: string
): InternalCandidate | null {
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

  // Extract Thai/localized address hint from embed payload if address was blank
  const provHintMatch = html.match(/\["0x[0-9a-f]+:0x[0-9a-f]+","[^"]+",\[[-\d.,]+\],"\d+"\],"[^"]+",\["([^"]+)"\]/i);
  const extraAddr = !cleanAddress && provHintMatch?.[1] ? decodeJsonEscapes(provHintMatch[1]) : "";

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

function extractEmbedCidList(html: string): string[] {
  const cids = Array.from(
    html.matchAll(/\[\["\d+","(\d+)"\],"[^"]+",null,\[\d+,\d+\][^\]]*"gcid:[^"]+"/g)
  ).map((m) => m[1]);
  return Array.from(new Set(cids));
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

  // Layer 1: Google Maps Embed query (returns either 1 exact spotlit venue OR up to 20 real CIDs!)
  try {
    const embRes = await fetch(
      `https://maps.google.com/maps?q=${encodeURIComponent(query)}&output=embed&hl=th`,
      {
        signal: AbortSignal.timeout(4500),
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
      if (single) {
        pushCandidate(single);
      }

      const multiCids = extractEmbedCidList(embHtml).slice(0, 6);
      if (multiCids.length > 0 && results.length < 5) {
        const resolvedMulti = await Promise.all(
          multiCids.map(async (cidDec) => {
            try {
              const er = await fetch(
                `https://maps.google.com/maps?cid=${cidDec}&output=embed&hl=th`,
                {
                  signal: AbortSignal.timeout(3500),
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
    // Fall through to Wikipedia / OSM fallback
  }

  // Layer 2: Wikipedia + Photon + Nominatim fallback ONLY if Google Embed returned fewer than 3 results
  if (results.length < 3) {
    const hasThaiChars = /[\u0E00-\u0E7F]/.test(query);
    const [wikiLandmarks, photonList, nomList] = await Promise.all([
      fetch(
        `https://th.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=4&prop=coordinates|pageimages|description&piprop=thumbnail&pithumbsize=240`,
        {
          signal: AbortSignal.timeout(3500),
          headers: { "User-Agent": "PuffyTripPlanner/1.0" },
        }
      )
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(`https://photon.komoot.io/api/?limit=5&q=${encodeURIComponent(query)}`, {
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
      // Prevent irrelevant foreign Wiki results for Thai queries (e.g. India cafe matching Thai "คาเฟ่...")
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
        mapsUrl: buildOfficialMapsUrl({
          name: wp.title,
          lat: coord.lat,
          lng: coord.lon,
        }),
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

  // Layer 3: Real place photos (Wikipedia batch/geo -> Google og:image -> Bing thumbnail guaranteed fallback)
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

  // Try quick Wikipedia GeoSearch for landmarks without photos, then fallback cleanly to Bing query thumb so every item has a real photo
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
    const { wikiTag, cid, placeId, ...clean } = item;
    void wikiTag;
    void cid;
    void placeId;
    return {
      ...clean,
      photoUrl: clean.photoUrl || buildBingThumbFallback(clean.name, clean.address) || undefined,
    };
  });
}
