"use client";

import React, { useMemo, useState } from "react";
import { Calendar, Camera, Download, Film, Heart, MapPin, Sparkles, X } from "lucide-react";
import { TravelBearMascot } from "@/components/cartoon/Mascots";
import PastelTripMap from "@/components/map/PastelTripMap";
import PhotoLightboxModal from "@/components/photos/PhotoLightboxModal";
import { PLACE_CATEGORIES } from "@/lib/constants/categories";
import { PlaceIcon } from "@/components/ui/PlaceIcon";
import { safeDecodeText } from "@/lib/utils/decode-text";
import { getPlacePhotoSrc } from "@/lib/utils/maps-url";
import type {
  CountryCode,
  Place,
  TripMember,
  TripPhoto,
  UserProfile,
} from "@/types/trip";

function computeTripDays(startDate: string, endDate: string): number {
  const s = Date.parse(`${startDate}T00:00:00Z`);
  const e = Date.parse(`${endDate}T00:00:00Z`);
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 1;
  return Math.max(1, Math.round((e - s) / 86_400_000) + 1);
}

export interface RecapTripSummary {
  id: string;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  coverGifUrl?: string;
  countries: CountryCode[];
}

interface TripRecapOverlayProps {
  trip: RecapTripSummary;
  places: Place[];
  members?: TripMember[];
  photos: TripPhoto[];
  /** Optional display vote counts for read-only public views without voter arrays */
  voterCountByPhotoId?: Record<string, number>;
  currentUser?: UserProfile | null;
  canEdit?: boolean;
  shareToken?: string;
  allowDownload?: boolean;
  embedded?: boolean;
  onVote?: (photoId: string) => void;
  onToggleHide?: (photoId: string) => void;
  onToggleTag?: (photoId: string, targetUserId: string) => void;
  onAssignPlace?: (photoId: string, placeId: string | null) => void;
  onUpdateCaption?: (photoId: string, caption: string) => void;
  onDelete?: (photoId: string) => void;
  onClose?: () => void;
}

export default function TripRecapOverlay({
  trip,
  places,
  members = [],
  photos,
  voterCountByPhotoId,
  currentUser,
  canEdit = false,
  shareToken,
  allowDownload = true,
  embedded = false,
  onVote,
  onToggleHide,
  onToggleTag,
  onAssignPlace,
  onUpdateCaption,
  onDelete,
  onClose,
}: TripRecapOverlayProps) {
  const [dayFilter, setDayFilter] = useState<number | "all">("all");
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [lightboxPhotoId, setLightboxPhotoId] = useState<string | null>(null);
  const [failedPhotoIds, setFailedPhotoIds] = useState<Record<string, boolean>>({});

  const dayCount = useMemo(
    () => computeTripDays(trip.startDate, trip.endDate),
    [trip.startDate, trip.endDate]
  );

  const daysList = useMemo(
    () => Array.from({ length: dayCount }, (_, i) => i + 1),
    [dayCount]
  );

  const visiblePhotos = useMemo(
    () =>
      photos
        .filter((p) => !p.isHidden)
        .sort((a, b) => {
          const ta = a.takenAt || a.createdAt || "";
          const tb = b.takenAt || b.createdAt || "";
          return ta.localeCompare(tb);
        }),
    [photos]
  );

  const filteredPlaces = useMemo(() => {
    const base = places.filter((p) => p.dayNumber !== null);
    if (dayFilter === "all") return base;
    return base.filter((p) => p.dayNumber === dayFilter);
  }, [dayFilter, places]);

  const photoCountByPlace = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const ph of visiblePhotos) {
      if (ph.placeId) {
        counts[ph.placeId] = (counts[ph.placeId] || 0) + 1;
      }
    }
    return counts;
  }, [visiblePhotos]);

  const photosByPlace = useMemo(() => {
    const map = new Map<string, TripPhoto[]>();
    for (const ph of visiblePhotos) {
      const key = ph.placeId || "__unassigned__";
      const list = map.get(key) || [];
      list.push(ph);
      map.set(key, list);
    }
    return map;
  }, [visiblePhotos]);

  const unassignedPhotos = useMemo(
    () => photosByPlace.get("__unassigned__") || [],
    [photosByPlace]
  );

  const orderedRecapPhotos = useMemo(() => {
    const list: TripPhoto[] = [];
    const seen = new Set<string>();
    const sortedPlaces = [...filteredPlaces].sort((a, b) => {
      const da = a.dayNumber ?? 999;
      const db = b.dayNumber ?? 999;
      if (da !== db) return da - db;
      return (a.startTime || "99:99").localeCompare(b.startTime || "99:99");
    });
    for (const pl of sortedPlaces) {
      for (const ph of photosByPlace.get(pl.id) || []) {
        if (!seen.has(ph.id)) {
          seen.add(ph.id);
          list.push(ph);
        }
      }
    }
    if (dayFilter === "all") {
      for (const ph of unassignedPhotos) {
        if (!seen.has(ph.id)) {
          seen.add(ph.id);
          list.push(ph);
        }
      }
    }
    return list;
  }, [dayFilter, filteredPlaces, photosByPlace, unassignedPhotos]);

  const lightboxIndex = useMemo(
    () => orderedRecapPhotos.findIndex((p) => p.id === lightboxPhotoId),
    [orderedRecapPhotos, lightboxPhotoId]
  );

  const lightboxPhoto =
    lightboxIndex >= 0 ? orderedRecapPhotos[lightboxIndex] : null;

  const buildPhotoUrl = (photoId: string, size: "w600" | "w1600", download = false) => {
    const params = new URLSearchParams({ size });
    if (download) params.set("download", "1");
    if (shareToken) {
      params.set("shareToken", shareToken);
    } else if (currentUser?.id) {
      params.set("userId", currentUser.id);
    }
    return `/api/drive-photo/${encodeURIComponent(photoId)}?${params.toString()}`;
  };

  const canDeletePhoto = (photo: TripPhoto): boolean => {
    if (!currentUser) return false;
    return canEdit && photo.uploaderId === currentUser.id;
  };

  const body = (
    <div
      className={
        embedded
          ? "w-full max-w-6xl mx-auto space-y-4"
          : "cartoon-card w-full max-w-6xl max-h-[92vh] bg-[#FFFDF9] flex flex-col overflow-hidden border-[#FFD6E8] animate-pop-in"
      }
    >
      {/* Header Banner */}
      <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-[#FFF0F6] via-[#FFF9E6] to-[#EFF9FF] border-b-2 border-[#FCE4EE] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {trip.coverGifUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={trip.coverGifUrl}
              alt={trip.title}
              className="w-14 h-14 rounded-2xl object-cover border-2 border-white shadow-sm shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-white border-2 border-[#FFD6E8] flex items-center justify-center shrink-0">
              <TravelBearMascot className="w-11 h-11" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FF8FAB] text-white text-[11px] font-extrabold">
                <Film className="w-3 h-3" />
                Trip Story Recap
              </span>
              {shareToken && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-[#7A4E00] border border-[#FFD166] text-[10px] font-bold">
                  {allowDownload ? "เปิดให้ดาวน์โหลดรูปได้" : "โหมดอ่านอย่างเดียว"}
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#4A3B52] truncate mt-0.5">
              {trip.title}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#7D6B88] font-semibold">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#FF8FAB]" />
                {trip.startDate} → {trip.endDate} ({dayCount} วัน)
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#7CC6FE]" />
                {places.filter((p) => p.dayNumber !== null).length} จุดหมาย
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Camera className="w-3.5 h-3.5 text-[#F59E0B]" />
                {visiblePhotos.length} ความทรงจำ
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Day selector */}
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-[320px] sm:max-w-[420px] pb-0.5">
            <button
              type="button"
              onClick={() => {
                setDayFilter("all");
                setSelectedPlaceId(null);
              }}
              className={`cartoon-btn px-3 py-1 rounded-full text-xs font-bold border-2 shrink-0 cursor-pointer ${
                dayFilter === "all"
                  ? "bg-[#FFD166] text-[#7A4E00] border-[#F59E0B] shadow-[0_2px_0_#F59E0B]"
                  : "bg-white text-[#6E5A78] border-[#EFE2EC]"
              }`}
            >
              ทุกวัน
            </button>
            {daysList.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setDayFilter(d);
                  setSelectedPlaceId(null);
                }}
                className={`cartoon-btn px-2.5 py-1 rounded-full text-xs font-bold border-2 shrink-0 cursor-pointer ${
                  dayFilter === d
                    ? "bg-[#FFD166] text-[#7A4E00] border-[#F59E0B] shadow-[0_2px_0_#F59E0B]"
                    : "bg-white text-[#6E5A78] border-[#EFE2EC]"
                }`}
              >
                Day {d}
              </button>
            ))}
          </div>

          {!embedded && onClose && (
            <button
              type="button"
              data-ui-sound="cancel"
              onClick={onClose}
              aria-label="ปิด Story Recap"
              className="cartoon-btn w-9 h-9 rounded-full bg-[#FFF0F6] hover:bg-[#FFE3EC] text-[#D6336C] border-2 border-[#FFB5CC] shadow-[0_2px_0_#FF8FAB] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Split Content: Left Route Map + Right Day-by-Day Polaroid Timeline */}
      <div
        className={`grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 sm:p-5 ${
          embedded ? "" : "flex-1 min-h-0 overflow-y-auto"
        }`}
      >
        <div className="lg:col-span-5">
          <PastelTripMap
            places={filteredPlaces}
            tripCountries={trip.countries}
            selectedPlaceId={selectedPlaceId}
            onSelectPlace={(id) => setSelectedPlaceId(id)}
            recapMode={true}
            recapPhotoCountByPlace={photoCountByPlace}
          />
        </div>

        <div className="lg:col-span-7 space-y-4">
          {daysList
            .filter((d) => dayFilter === "all" || dayFilter === d)
            .map((day) => {
              const dayPlaces = filteredPlaces
                .filter((p) => p.dayNumber === day)
                .sort((a, b) =>
                  (a.startTime || "99:99").localeCompare(b.startTime || "99:99")
                );

              return (
                <div
                  key={day}
                  className="cartoon-card p-3.5 sm:p-4 bg-white/95 border-[#FFE699] space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-[#FFF3B0] pb-2">
                    <div className="flex items-center gap-2">
                      <span className="px-3 py-1 rounded-full bg-[#FFF3B0] text-[#7A4E00] border border-[#FFD166] text-xs font-extrabold">
                        🌞 Day {day}
                      </span>
                      <span className="text-xs text-[#7D6B88] font-bold">
                        {dayPlaces.length} สถานที่
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-[#9D2B54] flex items-center gap-1">
                      <Camera className="w-3.5 h-3.5" />
                      {dayPlaces.reduce(
                        (sum, pl) => sum + (photosByPlace.get(pl.id)?.length || 0),
                        0
                      )}{" "}
                      รูป
                    </span>
                  </div>

                  {dayPlaces.length === 0 ? (
                    <p className="text-xs text-[#9E8EA6] italic py-2 text-center">
                      ยังไม่มีจุดหมายที่จัดลง Day {day}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {dayPlaces.map((place, stopIdx) => {
                        const cat = PLACE_CATEGORIES[place.category];
                        const stopPhotos = photosByPlace.get(place.id) || [];
                        const isSelected = selectedPlaceId === place.id;

                        return (
                          <div
                            key={place.id}
                            onClick={() => setSelectedPlaceId(place.id)}
                            className={`rounded-2xl border-2 p-3 transition cursor-pointer ${
                              isSelected
                                ? "bg-[#FFF5F9] border-[#FF8FAB] shadow-[0_3px_0_#FFB5CC]"
                                : "bg-[#FFFCFE] border-[#F4E6F1] hover:border-[#FFD6E8]"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="relative w-11 h-11 shrink-0">
                                  <div
                                    style={{ backgroundColor: cat.bgHex, borderColor: cat.borderHex }}
                                    className="w-11 h-11 rounded-2xl border-2 flex items-center justify-center text-lg overflow-hidden"
                                  >
                                    {!failedPhotoIds[`stop_${place.id}`] && getPlacePhotoSrc(place) ? (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={getPlacePhotoSrc(place)}
                                        alt={safeDecodeText(place.name)}
                                        referrerPolicy="no-referrer"
                                        onError={() =>
                                          setFailedPhotoIds((prev) => ({
                                            ...prev,
                                            [`stop_${place.id}`]: true,
                                          }))
                                        }
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <PlaceIcon value={place.customEmoji} category={place.category} className="w-6 h-6" />
                                    )}
                                  </div>
                                  <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-[#FF8FAB] border-2 border-white text-white text-[10px] font-extrabold flex items-center justify-center shadow-xs">
                                    {stopIdx + 1}
                                  </span>
                                  <span
                                    style={{ borderColor: cat.borderHex }}
                                    className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white border-[1.5px] flex items-center justify-center shadow-xs"
                                    title={cat.labelTh}
                                  >
                                    <PlaceIcon value={place.customEmoji} category={place.category} className="w-3.5 h-3.5" />
                                  </span>
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-sm font-extrabold text-[#4A3B52] truncate">
                                      {safeDecodeText(place.name)}
                                    </span>
                                    {place.startTime && (
                                      <span className="px-2 py-0.5 rounded-full bg-[#EFF9FF] text-[#075985] text-[10px] font-bold">
                                        {place.startTime}
                                        {place.endTime ? ` - ${place.endTime}` : ""}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-[#8E7C99] truncate">
                                    {place.provinceName}
                                    {place.districtName ? ` · ${place.districtName}` : ""}
                                  </p>
                                </div>
                              </div>
                              <span className="px-2 py-0.5 rounded-full bg-[#FFF9E6] text-[#92400E] border border-[#FFE699] text-[11px] font-bold shrink-0">
                                {stopPhotos.length} รูป
                              </span>
                            </div>

                            {stopPhotos.length > 0 && (
                              <div className="mt-2.5 flex gap-2.5 overflow-x-auto pb-1">
                                {stopPhotos.map((ph) => {
                                  const votes =
                                    voterCountByPhotoId?.[ph.id] ??
                                    ph.voterIds.length;
                                  const isFailed = failedPhotoIds[ph.id];
                                  return (
                                    <div
                                      key={ph.id}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setLightboxPhotoId(ph.id);
                                      }}
                                      className="shrink-0 w-28 sm:w-32 rounded-xl bg-white p-1.5 border border-[#EFE2EC] shadow-sm hover:scale-[1.02] transition"
                                    >
                                      <div className="relative aspect-square rounded-lg overflow-hidden bg-[#FAF2FA] flex items-center justify-center">
                                        {isFailed ? (
                                          <span className="text-[10px] text-[#9E8EA6] text-center px-1">
                                            ไม่มีภาพบน Drive
                                          </span>
                                        ) : (
                                          // eslint-disable-next-line @next/next/no-img-element
                                          <img
                                            src={buildPhotoUrl(ph.id, "w600")}
                                            alt={ph.caption || ph.fileName}
                                            loading="lazy"
                                            onError={() =>
                                              setFailedPhotoIds((prev) => ({
                                                ...prev,
                                                [ph.id]: true,
                                              }))
                                            }
                                            className="w-full h-full object-cover"
                                          />
                                        )}
                                        {votes > 0 && (
                                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-full bg-white/90 text-[#D6336C] text-[10px] font-extrabold flex items-center gap-0.5 shadow-sm">
                                            <Heart className="w-2.5 h-2.5 fill-[#FF5D8F] text-[#FF5D8F]" />
                                            {votes}
                                          </span>
                                        )}
                                      </div>
                                      <p className="mt-1 text-[10px] font-semibold text-[#5C4B66] truncate text-center">
                                        {ph.caption || ph.takenAt?.slice(11, 16) || "Moment"}
                                      </p>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

          {dayFilter === "all" && unassignedPhotos.length > 0 && (
            <div className="cartoon-card p-3.5 sm:p-4 bg-white/95 border-[#E2D4FF] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="px-3 py-1 rounded-full bg-[#F3E8FF] text-[#6B21A8] text-xs font-extrabold inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  รูปบรรยากาศระหว่างทาง / ยังไม่ผูกสถานที่
                </span>
                <span className="text-xs font-bold text-[#7D6B88]">
                  {unassignedPhotos.length} รูป
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                {unassignedPhotos.map((ph) => {
                  const isFailed = failedPhotoIds[ph.id];
                  return (
                    <button
                      key={ph.id}
                      type="button"
                      onClick={() => setLightboxPhotoId(ph.id)}
                      className="rounded-xl bg-white p-1 border border-[#EFE2EC] hover:border-[#B185DB] transition cursor-pointer text-left"
                    >
                      <div className="aspect-square rounded-lg overflow-hidden bg-[#FAF2FA] flex items-center justify-center">
                        {isFailed ? (
                          <span className="text-[10px] text-[#9E8EA6] px-1 text-center">
                            ไม่พบไฟล์
                          </span>
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={buildPhotoUrl(ph.id, "w600")}
                            alt={ph.caption || ph.fileName}
                            loading="lazy"
                            onError={() =>
                              setFailedPhotoIds((prev) => ({
                                ...prev,
                                [ph.id]: true,
                              }))
                            }
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {visiblePhotos.length === 0 && (
            <div className="cartoon-card p-6 bg-white/90 border-dashed border-[#FFB5CC] text-center space-y-2">
              <p className="text-sm font-extrabold text-[#5C4B66]">
                ยังไม่มีรูปภาพใน Story ทริปนี้
              </p>
              <p className="text-xs text-[#8E7C99]">
                ลองอัปโหลดรูปจากแท็บ รูปภาพ เพื่อให้ระบบจัดเรียงตามเส้นทางทริปให้อัตโนมัติได้เลย!
              </p>
            </div>
          )}

          {shareToken && allowDownload && visiblePhotos.length > 0 && (
            <div className="flex justify-end">
              <a
                href={buildPhotoUrl(visiblePhotos[0].id, "w1600", true)}
                className="hidden"
                aria-hidden="true"
              >
                <Download className="w-3 h-3" />
              </a>
            </div>
          )}
        </div>
      </div>

      {lightboxPhoto && (
        <PhotoLightboxModal
          key={lightboxPhoto.id}
          photo={lightboxPhoto}
          hasPrev={lightboxIndex > 0}
          hasNext={lightboxIndex < orderedRecapPhotos.length - 1}
          onPrev={() =>
            lightboxIndex > 0 &&
            setLightboxPhotoId(orderedRecapPhotos[lightboxIndex - 1].id)
          }
          onNext={() =>
            lightboxIndex < orderedRecapPhotos.length - 1 &&
            setLightboxPhotoId(orderedRecapPhotos[lightboxIndex + 1].id)
          }
          places={places}
          members={members}
          currentUser={currentUser}
          canEdit={canEdit}
          canDelete={canDeletePhoto(lightboxPhoto)}
          shareToken={shareToken}
          allowDownload={allowDownload}
          onVote={onVote}
          onToggleHide={onToggleHide}
          onToggleTag={onToggleTag}
          onAssignPlace={onAssignPlace}
          onUpdateCaption={onUpdateCaption}
          onDelete={onDelete}
          onClose={() => setLightboxPhotoId(null)}
        />
      )}
    </div>
  );

  if (embedded) {
    return body;
  }

  return (
    <div className="fixed inset-0 z-40 bg-[#3B2B4B]/55 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      {body}
    </div>
  );
}
