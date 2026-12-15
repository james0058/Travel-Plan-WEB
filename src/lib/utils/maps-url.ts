/**
 * Returns a Google Maps URL guaranteed to show a pin marker for the given place
 * across Desktop browsers and iOS/Android Google Maps apps.
 */
export function buildGoogleMapsPinUrl(params: {
  mapsUrl?: string | null;
  lat: number;
  lng: number;
}): string {
  const raw = String(params.mapsUrl || "").trim();
  const urlMatch = raw.match(/https?:\/\/[^\s<>'"]+/i);
  const candidate = urlMatch ? urlMatch[0] : "";

  if (candidate) {
    const isCameraOnlyView =
      /^https?:\/\/([^/]*\.)?google\.[^/]+\/maps\/?@-?\d+(\.\d+)?,-?\d+(\.\d+)?/i.test(
        candidate
      ) && !/\/maps\/place\/|[?&](?:q|query|cid|ftid)=/i.test(candidate);

    if (
      !isCameraOnlyView &&
      /^https?:\/\/([^/]*\.)?(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs|maps\.google\.|google\.[^/]+\/maps)/i.test(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return `https://www.google.com/maps/search/?api=1&query=${params.lat},${params.lng}`;
}
