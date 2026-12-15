import exifr from "exifr";
import type { PhotoMatchSource, Place, Trip, TripPhoto } from "@/types/trip";

export interface ExtractedPhotoExif {
  takenAt: string | null;
  exifLat: number | null;
  exifLng: number | null;
  cameraModel: string;
  width?: number;
  height?: number;
}

function parseFilenameTimestamp(name: string): string | null {
  // Matches patterns like IMG_20261215_103045 or PXL_20261215_103045123 or 2026-12-15 10.30.45
  const compact = name.match(/(20\d{2})(\d{2})(\d{2})[_-]?(\d{2})(\d{2})(\d{2})/);
  if (compact) {
    const [, y, m, d, hh, mm, ss] = compact;
    const dt = new Date(`${y}-${m}-${d}T${hh}:${mm}:${ss}+07:00`);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  }
  const dashed = name.match(/(20\d{2})[-_](\d{2})[-_](\d{2})[ T_-](\d{2})[:.](\d{2})[:.](\d{2})/);
  if (dashed) {
    const [, y, m, d, hh, mm, ss] = dashed;
    const dt = new Date(`${y}-${m}-${d}T${hh}:${mm}:${ss}+07:00`);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  }
  return null;
}

async function readImageDimensions(
  file: File
): Promise<{ width?: number; height?: number }> {
  if (typeof window === "undefined") return {};
  try {
    if (typeof createImageBitmap === "function") {
      const bmp = await createImageBitmap(file);
      const dims = { width: bmp.width, height: bmp.height };
      bmp.close();
      return dims;
    }
  } catch {
    // Fallback to HTMLImageElement for formats not supported by createImageBitmap
  }
  try {
    const url = URL.createObjectURL(file);
    try {
      const dims = await new Promise<{ width?: number; height?: number }>((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
        img.onerror = () => resolve({});
        img.src = url;
      });
      return dims;
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return {};
  }
}

/**
 * Extracts EXIF DateTimeOriginal, GPS lat/lng, camera model, and image dimensions
 * cleanly on the client BEFORE any upload or compression.
 */
export async function extractPhotoExif(file: File): Promise<ExtractedPhotoExif> {
  let takenAt: string | null = null;
  let exifLat: number | null = null;
  let exifLng: number | null = null;
  let cameraModel = "";
  let width: number | undefined;
  let height: number | undefined;

  try {
    const parsed = (await exifr.parse(file, {
      tiff: true,
      exif: true,
      gps: true,
    })) as
      | {
          DateTimeOriginal?: Date | string;
          CreateDate?: Date | string;
          ModifyDate?: Date | string;
          latitude?: number;
          longitude?: number;
          Make?: string;
          Model?: string;
          ExifImageWidth?: number;
          ExifImageHeight?: number;
        }
      | undefined;

    if (parsed) {
      const rawDate =
        parsed.DateTimeOriginal || parsed.CreateDate || parsed.ModifyDate;
      if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
        takenAt = rawDate.toISOString();
      } else if (typeof rawDate === "string") {
        const normalized = rawDate
          .trim()
          .replace(/^(\d{4}):(\d{2}):(\d{2})/, "$1-$2-$3");
        const dt = new Date(normalized);
        if (!Number.isNaN(dt.getTime())) {
          takenAt = dt.toISOString();
        }
      }

      if (
        typeof parsed.latitude === "number" &&
        typeof parsed.longitude === "number" &&
        Number.isFinite(parsed.latitude) &&
        Number.isFinite(parsed.longitude)
      ) {
        exifLat = parsed.latitude;
        exifLng = parsed.longitude;
      }

      const make = String(parsed.Make || "").trim();
      const model = String(parsed.Model || "").trim();
      cameraModel = model.startsWith(make)
        ? model
        : [make, model].filter(Boolean).join(" ").trim();

      if (typeof parsed.ExifImageWidth === "number") width = parsed.ExifImageWidth;
      if (typeof parsed.ExifImageHeight === "number") height = parsed.ExifImageHeight;
    }
  } catch {
    // Ignore EXIF parse failures (e.g. stripped LINE photos or RAW variants)
  }

  if (!takenAt) {
    takenAt = parseFilenameTimestamp(file.name);
  }
  if (!takenAt && file.lastModified) {
    const dt = new Date(file.lastModified);
    if (!Number.isNaN(dt.getTime())) takenAt = dt.toISOString();
  }

  if (!width || !height) {
    const dims = await readImageDimensions(file);
    width = width || dims.width;
    height = height || dims.height;
  }

  return {
    takenAt,
    exifLat,
    exifLng,
    cameraModel,
    width,
    height,
  };
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseHhMmToMinutes(hhmm?: string): number | null {
  if (!hhmm) return null;
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function getTripTimezoneOffsetHours(trip: Trip): number {
  if (trip.countries.includes("JP")) return 9;
  return 7;
}

/**
 * Matches a photo to a trip place using:
 * 1) GPS proximity (<= 1,500m)
 * 2) Trip day + time-window match (timezone-aware, +-45 min buffer)
 * 3) Fallback to unassigned
 */
export function matchPhotoToPlace(params: {
  takenAt: string | null;
  exifLat: number | null;
  exifLng: number | null;
  trip: Trip;
  places: Place[];
}): { placeId: string | null; matchSource: PhotoMatchSource; distanceMeters?: number } {
  const { takenAt, exifLat, exifLng, trip, places } = params;
  if (places.length === 0) {
    return { placeId: null, matchSource: "unassigned" };
  }

  // 1. GPS proximity match
  if (exifLat != null && exifLng != null) {
    let bestPlace: Place | null = null;
    let bestDist = Infinity;
    for (const p of places) {
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
      const dist = haversineMeters(exifLat, exifLng, p.lat, p.lng);
      if (dist <= 1500 && dist < bestDist) {
        bestDist = dist;
        bestPlace = p;
      }
    }
    if (bestPlace) {
      return {
        placeId: bestPlace.id,
        matchSource: "exif_gps",
        distanceMeters: Math.round(bestDist),
      };
    }
  }

  // 2. Timestamp + Itinerary Day/Time match
  if (takenAt) {
    const utcMs = Date.parse(takenAt);
    const startUtc = Date.parse(`${trip.startDate}T00:00:00Z`);
    if (!Number.isNaN(utcMs) && !Number.isNaN(startUtc)) {
      const tzOffsetMs = getTripTimezoneOffsetHours(trip) * 3_600_000;
      const localDate = new Date(utcMs + tzOffsetMs);
      const localMidnightMs = Date.UTC(
        localDate.getUTCFullYear(),
        localDate.getUTCMonth(),
        localDate.getUTCDate()
      );
      const dayNum = Math.floor((localMidnightMs - startUtc) / 86_400_000) + 1;
      const photoMinutes =
        localDate.getUTCHours() * 60 + localDate.getUTCMinutes();

      const sameDayPlaces = places.filter((p) => p.dayNumber === dayNum);
      if (sameDayPlaces.length > 0) {
        let bestTimePlace: Place | null = null;
        let bestDelta = Infinity;
        for (const p of sameDayPlaces) {
          const startMin = parseHhMmToMinutes(p.startTime);
          const endMin = parseHhMmToMinutes(p.endTime);
          if (startMin != null && endMin != null) {
            if (photoMinutes >= startMin - 45 && photoMinutes <= endMin + 45) {
              const mid = (startMin + endMin) / 2;
              const delta = Math.abs(photoMinutes - mid);
              if (delta < bestDelta) {
                bestDelta = delta;
                bestTimePlace = p;
              }
            }
          }
        }
        if (bestTimePlace) {
          return { placeId: bestTimePlace.id, matchSource: "exif_time" };
        }
        if (sameDayPlaces.length === 1) {
          return { placeId: sameDayPlaces[0].id, matchSource: "exif_time" };
        }
      }
    }
  }

  return { placeId: null, matchSource: "unassigned" };
}

export interface PhotoBurstCluster {
  key: string;
  leadPhoto: TripPhoto;
  photos: TripPhoto[];
}

/**
 * Groups consecutive photos by the same uploader taken within <= 8 seconds
 * into clean collapsible burst stacks ("ภาพถ่ายรัวคล้ายกัน").
 */
export function groupBurstPhotos(photos: TripPhoto[]): PhotoBurstCluster[] {
  const sorted = [...photos].sort((a, b) => {
    const ta = a.takenAt || a.createdAt;
    const tb = b.takenAt || b.createdAt;
    return ta.localeCompare(tb);
  });

  const clusters: PhotoBurstCluster[] = [];
  for (const photo of sorted) {
    const last = clusters[clusters.length - 1];
    if (last && last.leadPhoto.uploaderId === photo.uploaderId) {
      const prevTail = last.photos[last.photos.length - 1];
      const tPrev = Date.parse(prevTail.takenAt || "");
      const tCur = Date.parse(photo.takenAt || "");
      if (
        !Number.isNaN(tPrev) &&
        !Number.isNaN(tCur) &&
        Math.abs(tCur - tPrev) <= 8000 &&
        prevTail.placeId === photo.placeId
      ) {
        last.photos.push(photo);
        continue;
      }
    }
    clusters.push({
      key: photo.id,
      leadPhoto: photo,
      photos: [photo],
    });
  }

  return clusters;
}
