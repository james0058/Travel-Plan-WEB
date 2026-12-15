import fs from "fs";
import path from "path";
import type { SharedTripDatabase } from "@/lib/store/seed-demo";
import type { PublicRecapPayload, TripPhoto, TripPhotoShare } from "@/types/trip";

const DATA_DIR = path.join(process.cwd(), ".data");
const STATE_FILE = path.join(DATA_DIR, "state.json");
const PHOTOS_FILE = path.join(DATA_DIR, "photos.json");

export interface StoredDriveTokenRecord {
  userId: string;
  googleEmail: string;
  encryptedRefreshToken: string;
  rootFolderId: string;
  status: "connected" | "revoked";
  updatedAt: string;
}

export interface LocalPhotoStoreData {
  driveTokens: Record<string, StoredDriveTokenRecord>;
  photos: TripPhoto[];
  shares: Record<string, TripPhotoShare>;
}

export function readSharedAppState(): SharedTripDatabase | null {
  try {
    if (!fs.existsSync(STATE_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) as {
      state?: SharedTripDatabase;
    };
    return raw.state || null;
  } catch {
    return null;
  }
}

export function readLocalPhotoStore(): LocalPhotoStoreData {
  try {
    if (!fs.existsSync(PHOTOS_FILE)) {
      return { driveTokens: {}, photos: [], shares: {} };
    }
    const raw = JSON.parse(fs.readFileSync(PHOTOS_FILE, "utf8")) as Partial<LocalPhotoStoreData>;
    return {
      driveTokens: raw.driveTokens || {},
      photos: Array.isArray(raw.photos) ? raw.photos : [],
      shares: raw.shares || {},
    };
  } catch {
    return { driveTokens: {}, photos: [], shares: {} };
  }
}

export function writeLocalPhotoStore(next: LocalPhotoStoreData): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(PHOTOS_FILE, JSON.stringify(next), "utf8");
}

export function isUserMemberOfTripDocker(tripId: string, userId: string): boolean {
  if (!tripId || !userId) return false;
  const st = readSharedAppState();
  if (!st) return false;
  const trip = (st.trips || []).find((t) => t.id === tripId);
  if (trip?.ownerId === userId) return true;
  return (st.members || []).some((m) => m.tripId === tripId && m.userId === userId);
}

export function isUserTripOwnerDocker(tripId: string, userId: string): boolean {
  if (!tripId || !userId) return false;
  const st = readSharedAppState();
  if (!st) return false;
  const trip = (st.trips || []).find((t) => t.id === tripId);
  if (trip?.ownerId === userId) return true;
  return (st.members || []).some(
    (m) => m.tripId === tripId && m.userId === userId && m.role === "owner"
  );
}

export function buildPublicRecapDocker(token: string): PublicRecapPayload | null {
  const store = readLocalPhotoStore();
  const share = Object.values(store.shares).find(
    (s) => s.shareToken === token && s.isEnabled
  );
  if (!share) return null;

  const st = readSharedAppState();
  const trip = st?.trips?.find((t) => t.id === share.tripId);
  if (!trip) return null;

  const places = (st?.places || [])
    .filter((p) => p.tripId === trip.id)
    .map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      lat: p.lat,
      lng: p.lng,
      countryCode: p.countryCode,
      countryName: p.countryName,
      provinceId: p.provinceId,
      provinceName: p.provinceName,
      districtId: p.districtId,
      districtName: p.districtName,
      dayNumber: p.dayNumber,
      startTime: p.startTime,
      endTime: p.endTime,
      iconUrl: p.iconUrl,
      customEmoji: p.customEmoji,
    }));

  const photos = store.photos
    .filter((ph) => ph.tripId === trip.id && !ph.isHidden)
    .map((ph) => ({
      id: ph.id,
      placeId: ph.placeId,
      fileName: ph.fileName,
      width: ph.width,
      height: ph.height,
      takenAt: ph.takenAt,
      caption: ph.caption,
      voterCount: ph.voterIds.length,
    }));

  return {
    trip: {
      id: trip.id,
      title: trip.title,
      description: trip.description,
      startDate: trip.startDate,
      endDate: trip.endDate,
      coverGifUrl: trip.coverGifUrl,
      countries: trip.countries,
    },
    places,
    photos,
    allowDownload: Boolean(share.allowDownload),
  };
}
