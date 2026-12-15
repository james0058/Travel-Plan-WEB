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

export function splitPlaceTitleAndAddress(rawTitle: string): {
  name: string;
  address: string;
} {
  const full = safeDecodeText(decodeJsonEscapes(rawTitle))
    .replace(/\s+/g, " ")
    .trim();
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
      : `https://www.google.com/maps/@${lat},${lng},16z`,
    source: "google",
  };
}

export async function searchPlacesByName(
  rawQuery: string
): Promise<PlaceSearchCandidate[]> {
  const query = rawQuery.trim();
  if (query.length < 2) return [];

  const results: PlaceSearchCandidate[] = [];
  const seenKeys = new Set<string>();
  const pushCandidate = (item: PlaceSearchCandidate | null) => {
    if (!item || !item.name) return;
    const key = `${item.name.toLowerCase()}@${item.lat.toFixed(3)},${item.lng.toFixed(3)}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    results.push(item);
  };

  // Layer 1: Google Maps search (extracts single direct hit, inline multi-hits, or top CIDs -> lightweight 3KB embed)
  try {
    const tbmUrl = `https://www.google.com/search?tbm=map&hl=th&gl=th&q=${encodeURIComponent(query)}`;
    const tbmRes = await fetch(tbmUrl, {
      signal: AbortSignal.timeout(5500),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept-Language": "th,en;q=0.9",
        Cookie: "SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg; CONSENT=YES+cb",
      },
    });
    if (tbmRes.ok) {
      const body = await tbmRes.text();

      // 1a. Inline place entries (e.g., exact entity or multi-hit landmarks)
      const inlineRe =
        /\[null,null,(-?\d{1,2}\.\d{4,}),(-?\d{1,3}\.\d{4,})\],"(0x[0-9a-f]+:0x[0-9a-f]+)","([^"]+)"(?:,null,\[([^\]]*)\])?/gi;
      let m: RegExpExecArray | null;
      while ((m = inlineRe.exec(body)) !== null && results.length < 6) {
        const lat = parseFloat(m[1]);
        const lng = parseFloat(m[2]);
        const ftid = m[3];
        const hex = ftid.split(":")[1];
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

      // 1b. Multiple landmark format: "ftid",[null,null,lat,lng],"full label"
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

      // 1c. Spotlight CID list format ("คาเฟ่ เขาใหญ่"): resolve top 6 CIDs in parallel via 3KB output=embed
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
                    signal: AbortSignal.timeout(4500),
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
          for (const item of resolved) {
            pushCandidate(item);
          }
        }
      }
    }
  } catch {
    // Fall through to Photon / Nominatim
  }

  // Layer 2: Direct Google Embed (works on Edge IPs) + Photon & Nominatim fallback
  if (results.length < 3) {
    const [embedHit, photonList, nomList] = await Promise.all([
      fetch(
        `https://maps.google.com/maps?q=${encodeURIComponent(query)}&output=embed&hl=th`,
        {
          signal: AbortSignal.timeout(4500),
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            "Accept-Language": "th,en;q=0.9",
          },
        }
      )
        .then(async (r) => (r.ok ? parseEmbedPlaceDetails(await r.text()) : null))
        .catch(() => null),
      fetch(`https://photon.komoot.io/api/?limit=6&q=${encodeURIComponent(query)}`, {
        signal: AbortSignal.timeout(4000),
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=1&accept-language=th,ja,en&q=${encodeURIComponent(query)}`,
        {
          signal: AbortSignal.timeout(4500),
          headers: { "User-Agent": "PuffyTripPlanner/1.0" },
        }
      )
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]);

    pushCandidate(embedHit);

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
          mapsUrl: `https://www.google.com/maps/@${lat},${lng},16z`,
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
          mapsUrl: `https://www.google.com/maps/@${lat},${lng},16z`,
          source: "osm",
        });
      }
    }
  }

  return results.slice(0, 8);
}
