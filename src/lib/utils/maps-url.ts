/**
 * Returns a Google Maps URL guaranteed to show a named place card (or pin)
 * across Desktop browsers and iOS/Android Google Maps apps.
 */
export function buildGoogleMapsPinUrl(params: {
  mapsUrl?: string | null;
  lat: number;
  lng: number;
  name?: string | null;
  provinceName?: string | null;
}): string {
  const raw = String(params.mapsUrl || "").trim();
  const urlMatch = raw.match(/https?:\/\/[^\s<>'"]+/i);
  const candidate = urlMatch ? urlMatch[0] : "";

  if (candidate) {
    const isGoogleHost =
      /^https?:\/\/([^/]*\.)?(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs|maps\.google\.|google\.[^/]+\/maps)/i.test(
        candidate
      );

    if (isGoogleHost) {
      // Short links & explicit Place/CID links always open the real Google place page
      if (
        /^https?:\/\/([^/]*\.)?(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs)/i.test(
          candidate
        ) ||
        /[?&](?:query_place_id|cid|ftid)=/i.test(candidate)
      ) {
        return candidate;
      }

      // Check whether /maps/place/<segment> is a real place name (not coordinates / DMS)
      const placeSegMatch = candidate.match(/\/maps\/place\/([^/?#]+)/i);
      if (
        placeSegMatch &&
        !/^-?\d+\.\d+%2C|^\d+%C2%B0|\d+°/i.test(placeSegMatch[1])
      ) {
        return candidate;
      }

      // Check whether ?q= or ?query= is a real place name (not plain "lat,lng" coordinates)
      try {
        const parsed = new URL(candidate);
        const qVal = (
          parsed.searchParams.get("query") ||
          parsed.searchParams.get("q") ||
          ""
        ).trim();
        if (qVal && !/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(qVal)) {
          return candidate;
        }
      } catch {
        // Fall through
      }
    }
  }

  // Prefer named place search when original URL only had camera viewport or raw coordinates
  const cleanName = String(params.name || "").trim();
  if (cleanName.length >= 2 && !/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(cleanName)) {
    const queryText = [cleanName, String(params.provinceName || "").trim()]
      .filter(Boolean)
      .join(" ");
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryText)}`;
  }

  return `https://www.google.com/maps/search/?api=1&query=${params.lat},${params.lng}`;
}

/**
 * Resolves the real place photo URL for cards and map markers.
 * Uses saved `iconUrl` first, or falls back to a fast Bing landmark/venue thumbnail for older places.
 */
export function getPlacePhotoSrc(place: {
  iconUrl?: string | null;
  name?: string | null;
  provinceName?: string | null;
}): string {
  if (place.iconUrl && place.iconUrl.trim()) {
    return place.iconUrl.trim();
  }
  const cleanName = String(place.name || "")
    .replace(/%[0-9A-Fa-f]{2}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleanName.length < 2) return "";
  const prov = String(place.provinceName || "").trim();
  const query = [cleanName, prov].filter(Boolean).join(" ");
  return `https://tse2.mm.bing.net/th?q=${encodeURIComponent(query)}&w=160&h=160&c=7&rs=1&p=0`;
}
