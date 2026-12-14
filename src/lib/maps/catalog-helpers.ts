import thCatalog from "./th-catalog.json";
import jpCatalog from "./jp-catalog.json";

export interface ThProvince {
  code: string;
  th: string;
  en: string;
  lat: number;
  lon: number;
}

export interface ThDistrict {
  code: string;
  proCode: string;
  th: string;
  en: string;
  lat: number;
  lon: number;
}

export interface JpPrefecture {
  code: string;
  ja: string;
  en: string;
  raw: string;
}

export interface JpDistrict {
  code: string;
  prefCode: string;
  ja: string;
  sub: string;
}

export const TH_PROVINCES: ThProvince[] = thCatalog.provinces;
export const TH_DISTRICTS: ThDistrict[] = thCatalog.districts;
export const JP_PREFECTURES: JpPrefecture[] = jpCatalog.prefectures;
export const JP_DISTRICTS: JpDistrict[] = jpCatalog.districts;

function distSq(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = lat1 - lat2;
  const dLon = lon1 - lon2;
  return dLat * dLat + dLon * dLon;
}

export function findNearestThDistrict(lat: number, lng: number): {
  province: ThProvince;
  district: ThDistrict;
} {
  let bestDist = TH_DISTRICTS[0];
  let bestScore = Infinity;
  for (const d of TH_DISTRICTS) {
    const s = distSq(lat, lng, d.lat, d.lon);
    if (s < bestScore) {
      bestScore = s;
      bestDist = d;
    }
  }
  const province =
    TH_PROVINCES.find((p) => p.code === bestDist.proCode) ?? TH_PROVINCES[0];
  return { province, district: bestDist };
}

export function matchThProvinceByName(name: string): ThProvince | undefined {
  const normalized = name
    .replace(/จังหวัด|จ\.|Province|Changwat/gi, "")
    .trim()
    .toLowerCase();
  if (!normalized) return undefined;
  if (normalized.includes("bangkok") || normalized.includes("กรุงเทพ")) {
    return TH_PROVINCES.find((p) => p.code === "10");
  }
  return TH_PROVINCES.find(
    (p) =>
      p.th.toLowerCase() === normalized ||
      p.en.toLowerCase() === normalized ||
      p.en.toLowerCase().includes(normalized) ||
      normalized.includes(p.th.toLowerCase())
  );
}

export function matchJpPrefectureByName(name: string): JpPrefecture | undefined {
  const normalized = name
    .replace(/都|府|県|Prefecture|Fu|Ken|To/gi, "")
    .trim()
    .toLowerCase();
  if (!normalized) return undefined;
  return JP_PREFECTURES.find(
    (p) =>
      p.en.toLowerCase() === normalized ||
      p.ja.replace(/都|府|県/g, "") === normalized ||
      p.ja === name.trim() ||
      p.raw.toLowerCase().includes(normalized)
  );
}

export function matchJpDistrictByName(
  prefCode: string,
  name: string
): JpDistrict | undefined {
  const clean = name.trim();
  if (!clean) return undefined;
  const list = JP_DISTRICTS.filter((d) => d.prefCode === prefCode);
  return (
    list.find((d) => d.ja === clean) ??
    list.find((d) => clean.includes(d.ja) || d.ja.includes(clean))
  );
}
