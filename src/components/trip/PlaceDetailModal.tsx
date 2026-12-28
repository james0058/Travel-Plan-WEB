"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Heart,
  ImagePlus,
  Loader2,
  MapPin,
  Receipt,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { PLACE_CATEGORIES } from "@/lib/constants/categories";
import {
  getCanonicalTopicLabel,
  getPlaceExtraEntries,
} from "@/lib/constants/place-extra-topics";
import { safeDecodeText } from "@/lib/utils/decode-text";
import { getPlacePhotoSrc } from "@/lib/utils/maps-url";
import { formatTripDayDate } from "@/lib/utils/trip-dates";
import {
  connectGoogleDrivePopup,
  uploadImageToGoogleDrive,
} from "@/lib/utils/upload-image";
import type {
  Place,
  Trip,
  TripExpense,
  TripMember,
  TripPhoto,
  UserProfile,
} from "@/types/trip";

interface PlaceDetailModalProps {
  place: Place;
  trip: Trip;
  members: TripMember[];
  expenses: TripExpense[];
  placePhotos: TripPhoto[];
  currentUser: UserProfile;
  googleClientId: string;
  canEdit: boolean;
  onClose: () => void;
  onEdit: (place: Place) => void;
  onToggleVote: (placeId: string) => void;
  onUpdatePlace: (placeId: string, patch: Partial<Place>) => void;
}

interface LightboxState {
  urls: string[];
  index: number;
}

const placeMapsPhotosCache = new Map<string, string[]>();

export default function PlaceDetailModal({
  place,
  trip,
  members,
  expenses,
  placePhotos,
  currentUser,
  googleClientId,
  canEdit,
  onClose,
  onEdit,
  onToggleVote,
  onUpdatePlace,
}: PlaceDetailModalProps) {
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [copiedCoords, setCopiedCoords] = useState(false);

  // Hero Carousel State
  const [mapsPhotos, setMapsPhotos] = useState<string[]>(
    () => placeMapsPhotosCache.get(place.id) || []
  );
  const [failedHeroUrls, setFailedHeroUrls] = useState<Record<string, boolean>>({});
  const [slideIndex, setSlideIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const pointerStartX = useRef<number | null>(null);
  const didDragHero = useRef(false);
  const lightboxPointerStartX = useRef<number | null>(null);

  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightbox(null);
      } else if (e.key === "ArrowLeft" && lightbox.urls.length > 1) {
        setLightbox((prev) =>
          prev
            ? {
                ...prev,
                index: (prev.index - 1 + prev.urls.length) % prev.urls.length,
              }
            : null
        );
      } else if (e.key === "ArrowRight" && lightbox.urls.length > 1) {
        setLightbox((prev) =>
          prev ? { ...prev, index: (prev.index + 1) % prev.urls.length } : null
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightbox]);

  useEffect(() => {
    if (placeMapsPhotosCache.has(place.id)) return;
    let active = true;
    const params = new URLSearchParams();
    if (place.mapsUrl) params.set("mapsUrl", place.mapsUrl);
    if (place.name) params.set("name", safeDecodeText(place.name));
    if (place.provinceName) params.set("province", place.provinceName);

    fetch(`/api/place-photos?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { photos?: string[] } | null) => {
        if (!active) return;
        const list = Array.isArray(data?.photos) ? data.photos : [];
        placeMapsPhotosCache.set(place.id, list);
        setMapsPhotos(list);
      })
      .catch(() => {
        // Ignore network errors
      });
    return () => {
      active = false;
    };
  }, [place.id, place.mapsUrl, place.name, place.provinceName]);

  // ExtraInfo Google Drive Upload State
  const [uploadingTopicId, setUploadingTopicId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [needsDriveConnect, setNeedsDriveConnect] = useState(false);
  const [connectingDrive, setConnectingDrive] = useState(false);

  const cat = PLACE_CATEGORIES[place.category];
  const dayDate =
    place.dayNumber !== null
      ? formatTripDayDate(trip.startDate, place.dayNumber, { withWeekday: true })
      : "";

  // Build deduplicated Hero Carousel URLs: custom cover / fetched Google Maps photos + linked Drive album photos
  const heroUrls = useMemo(() => {
    const list: string[] = [];
    const isCustomUploadedCover =
      Boolean(place.iconUrl) &&
      (place.iconUrl!.startsWith("/api/media/") ||
        place.iconUrl!.startsWith("/api/drive-photo/"));

    if (mapsPhotos.length > 0) {
      if (isCustomUploadedCover && place.iconUrl) {
        list.push(place.iconUrl);
      }
      for (const u of mapsPhotos) {
        if (!list.includes(u)) list.push(u);
      }
    } else {
      const primary = getPlacePhotoSrc(place);
      if (primary) list.push(primary);
    }

    for (const p of placePhotos) {
      const driveUrl = `/api/drive-photo/${encodeURIComponent(p.id)}?size=w1000`;
      if (!list.includes(driveUrl)) list.push(driveUrl);
    }
    return list.filter((u) => !failedHeroUrls[u]);
  }, [place, mapsPhotos, placePhotos, failedHeroUrls]);

  const activeSlideIndex =
    heroUrls.length > 0 ? Math.min(slideIndex, heroUrls.length - 1) : 0;

  useEffect(() => {
    if (heroUrls.length <= 1 || isPaused || lightbox) return;
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % heroUrls.length);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [heroUrls.length, isPaused, lightbox]);

  const extraItems = useMemo(
    () =>
      (place.extraInfo || []).filter(
        (item) =>
          getPlaceExtraEntries(item).length > 0 ||
          (item.imageUrls?.length || 0) > 0 ||
          Boolean(item.label?.trim())
      ),
    [place.extraInfo]
  );

  const linkedExpenses = useMemo(
    () => expenses.filter((exp) => exp.placeId === place.id),
    [expenses, place.id]
  );

  const voters = useMemo(
    () =>
      place.voterIds.map((vid) => {
        const found = members.find((m) => m.userId === vid);
        return {
          id: vid,
          name: found?.profile.displayName || "สมาชิก",
        };
      }),
    [place.voterIds, members]
  );

  const hasVoted = place.voterIds.includes(currentUser.id);

  const createdLabel = useMemo(() => {
    if (!place.createdAt) return "";
    const d = new Date(place.createdAt);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("th-TH", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }, [place.createdAt]);

  const handleCopyCoords = async () => {
    const text = `${place.lat.toFixed(6)}, ${place.lng.toFixed(6)}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCoords(true);
      window.setTimeout(() => setCopiedCoords(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleUploadTopicImages = async (
    topicId: string,
    topicKey: string,
    topicLabel: string,
    files: FileList | null
  ) => {
    if (!files || files.length === 0 || !canEdit) return;
    const currentList = place.extraInfo || [];
    const target = currentList.find((x) => x.id === topicId);
    if (!target) return;

    const existing = target.imageUrls || [];
    const remaining = Math.max(0, 4 - existing.length);
    if (remaining === 0) return;

    const picked = Array.from(files).slice(0, remaining);
    setUploadError("");
    setNeedsDriveConnect(false);
    setUploadingTopicId(topicId);
    try {
      const results = await Promise.all(
        picked.map((file) =>
          uploadImageToGoogleDrive({
            file,
            tripId: trip.id,
            tripTitle: trip.title,
            placeId: place.id,
            uploaderName: currentUser.displayName,
            uploaderAvatarUrl: currentUser.avatarUrl,
            prefix: topicKey,
            caption: topicLabel,
          })
        )
      );
      const uploaded = results
        .map((r) => r.url)
        .filter((u): u is string => Boolean(u));
      const needDrive = results.some((r) => r.driveNotConnected);
      const firstError = results.find((r) => !r.url && r.error)?.error;

      if (needDrive) setNeedsDriveConnect(true);
      if (firstError) setUploadError(firstError);

      if (uploaded.length > 0) {
        const nextExtraInfo = currentList.map((item) =>
          item.id === topicId
            ? {
                ...item,
                imageUrls: [...(item.imageUrls || []), ...uploaded].slice(0, 4),
              }
            : item
        );
        onUpdatePlace(place.id, { extraInfo: nextExtraInfo });
      }
    } finally {
      setUploadingTopicId(null);
    }
  };

  const handleRemoveTopicImage = (topicId: string, imgIdx: number) => {
    if (!canEdit) return;
    const nextExtraInfo = (place.extraInfo || []).map((item) =>
      item.id === topicId
        ? {
            ...item,
            imageUrls: (item.imageUrls || []).filter((_, i) => i !== imgIdx),
          }
        : item
    );
    onUpdatePlace(place.id, { extraInfo: nextExtraInfo });
  };

  const locationText = [
    place.districtName,
    place.provinceName || place.countryName,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="cartoon-card w-full max-w-lg sm:max-w-xl max-h-[90vh] flex flex-col overflow-hidden bg-[#FFFDF9] border-2 border-[#FFD6E8] rounded-3xl shadow-2xl animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header: Title + tiny category on left, Blue Edit + Close X on right */}
        <div className="px-4 sm:px-5 py-3 border-b border-[#F5D0E2] flex items-center justify-between gap-2 shrink-0 bg-[#FFFDF9]">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-extrabold text-[#4A3B52] truncate">
              {safeDecodeText(place.name)}
            </h3>
            <span className="text-[11px] font-semibold text-[#7D6B88] opacity-75">
              {cat.labelTh}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(place);
                }}
                className="cartoon-btn px-3 py-1.5 rounded-full bg-[#FFF3B0] hover:bg-[#FDE68A] text-[#7A5400] border border-[#FFD166] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>แก้ไข</span>
              </button>
            )}
            <button
              type="button"
              data-ui-sound="close"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-[#FFE3EC] hover:bg-[#FFD6E8] text-[#9D2B54] flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="ปิด"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Auto-Sliding Hero Photo Carousel */}
          {heroUrls.length > 0 && (
            <div
              className="relative w-full h-48 sm:h-56 rounded-2xl overflow-hidden border border-[#FFD6E8] bg-[#FFF3B0] select-none touch-pan-y"
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
              onPointerDown={(e) => {
                pointerStartX.current = e.clientX;
                didDragHero.current = false;
              }}
              onPointerUp={(e) => {
                if (pointerStartX.current === null || heroUrls.length <= 1) {
                  pointerStartX.current = null;
                  return;
                }
                const diff = e.clientX - pointerStartX.current;
                pointerStartX.current = null;
                if (Math.abs(diff) < 30) return;
                didDragHero.current = true;
                if (diff < 0) {
                  setSlideIndex((prev) => (prev + 1) % heroUrls.length);
                } else {
                  setSlideIndex(
                    (prev) => (prev - 1 + heroUrls.length) % heroUrls.length
                  );
                }
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={heroUrls[activeSlideIndex]}
                alt={safeDecodeText(place.name)}
                draggable={false}
                referrerPolicy="no-referrer"
                onError={() => {
                  const badUrl = heroUrls[activeSlideIndex];
                  if (badUrl) {
                    setFailedHeroUrls((prev) => ({ ...prev, [badUrl]: true }));
                  }
                }}
                className="w-full h-full object-cover cursor-zoom-in transition-opacity duration-300"
                onClick={() => {
                  if (didDragHero.current) {
                    didDragHero.current = false;
                    return;
                  }
                  setLightbox({ urls: heroUrls, index: activeSlideIndex });
                }}
              />

              {heroUrls.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSlideIndex(
                        (prev) => (prev - 1 + heroUrls.length) % heroUrls.length
                      );
                    }}
                    className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/75 hover:bg-black/90 text-white border-2 border-white/85 shadow-lg flex items-center justify-center cursor-pointer"
                    aria-label="รูปก่อนหน้า"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSlideIndex((prev) => (prev + 1) % heroUrls.length);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/75 hover:bg-black/90 text-white border-2 border-white/85 shadow-lg flex items-center justify-center cursor-pointer"
                    aria-label="รูปถัดไป"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>

                  {/* Centered Dot Indicators */}
                  <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55">
                    {heroUrls.map((_, idx) => (
                      <button
                        key={`hero-dot-${idx}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSlideIndex(idx);
                        }}
                        aria-label={`รูปที่ ${idx + 1}`}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          idx === activeSlideIndex
                            ? "w-4 bg-white"
                            : "w-1.5 bg-white/55 hover:bg-white/80"
                        }`}
                      />
                    ))}
                  </div>
                </>
              )}

              {/* Place Icon in bottom-right corner */}
              <span
                style={{ borderColor: cat.borderHex }}
                className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full bg-white/95 border-2 flex items-center justify-center text-base leading-none shadow-md pointer-events-none"
                title={cat.labelTh}
              >
                {place.customEmoji || cat.emoji}
              </span>
            </div>
          )}

          {/* Compact Meta & Quick Actions */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F0F9FF] border border-[#BCE0FD] text-[#075985] font-bold">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {place.dayNumber !== null
                    ? `Day ${place.dayNumber}${dayDate ? ` (${dayDate})` : ""}`
                    : "รอลงแพลน"}
                </span>
              </span>

              {(place.startTime || place.endTime) && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E0F2FE] border border-[#BAE6FD] text-[#0369A1] font-bold">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {place.startTime || "--:--"}
                    {place.endTime ? ` – ${place.endTime} น.` : " น."}
                  </span>
                </span>
              )}

              {locationText && (
                <span className="inline-flex items-center gap-1 text-[#5C4B66] font-semibold">
                  <MapPin className="w-3.5 h-3.5 text-[#FF5D8F] shrink-0" />
                  <span>{locationText}</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {place.mapsUrl && (
                <a
                  href={place.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cartoon-btn px-3 py-1.5 rounded-full bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7CC6FE] text-[#075985] text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Google Maps</span>
                </a>
              )}
              <button
                type="button"
                onClick={handleCopyCoords}
                className="px-3 py-1.5 rounded-full bg-[#FAF5FF] hover:bg-[#F3E8FF] border border-[#E9D5FF] text-[#6B21A8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedCoords ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                    <span>คัดลอกพิกัดแล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>คัดลอกพิกัด</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Description (conditional) */}
          {place.description?.trim() && (
            <div className="space-y-1.5">
              <p className="text-xs font-extrabold text-[#9D2B54]">
                📝 รายละเอียด
              </p>
              <p className="text-xs sm:text-sm text-[#4A3B52] bg-[#FFF9F0] border border-[#F5D0E2]/80 rounded-2xl p-3.5 whitespace-pre-wrap leading-relaxed">
                {place.description}
              </p>
            </div>
          )}

          {/* Linked Expenses (conditional) */}
          {linkedExpenses.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-extrabold text-[#075985] flex items-center gap-1">
                <Receipt className="w-3.5 h-3.5" />
                <span>ค่าใช้จ่าย ({linkedExpenses.length})</span>
              </p>
              <div className="space-y-1.5">
                {linkedExpenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="rounded-xl border border-[#BCE0FD] bg-[#F0F9FF] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-bold text-[#075985] truncate">
                      {exp.title}
                    </span>
                    <span className="font-extrabold text-[#0369A1] shrink-0">
                      {exp.amount.toLocaleString()} {exp.currency}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Extra Info Items with "+ เพิ่มรูป" inline on Topic Title */}
          {extraItems.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-extrabold text-[#5B328A] flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[#A855F7]" />
                <span>ข้อมูลเพิ่มเติม</span>
              </p>

              {uploadError && (
                <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#991B1B]">
                  <span>{uploadError}</span>
                  <div className="flex items-center gap-2">
                    {needsDriveConnect && (
                      <button
                        type="button"
                        disabled={connectingDrive}
                        onClick={async () => {
                          setConnectingDrive(true);
                          const res = await connectGoogleDrivePopup({
                            googleClientId,
                            userId: currentUser.id,
                            userEmail: currentUser.email,
                          });
                          setConnectingDrive(false);
                          if (res.ok) {
                            setNeedsDriveConnect(false);
                            setUploadError("");
                          } else if (res.error) {
                            setUploadError(res.error);
                          }
                        }}
                        className="px-2.5 py-1 rounded-full bg-[#6B21A8] hover:bg-[#581C87] text-white font-extrabold cursor-pointer disabled:opacity-60"
                      >
                        {connectingDrive
                          ? "กำลังเชื่อมต่อ..."
                          : "เชื่อมต่อ Google Drive"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setUploadError("")}
                      className="font-bold hover:underline cursor-pointer"
                    >
                      ปิด
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                {extraItems.map((item) => {
                  const entries = getPlaceExtraEntries(item);
                  const images = item.imageUrls || [];
                  const topicLabel = getCanonicalTopicLabel(
                    item.topicKey,
                    item.label
                  );
                  const isUploading = uploadingTopicId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[#EDE2FF] bg-white p-3.5 space-y-2.5 shadow-xs"
                    >
                      {/* Topic Header with inline "+ เพิ่มรูป" */}
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs sm:text-sm font-extrabold text-[#5B328A] truncate">
                          {topicLabel}
                        </p>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] font-bold text-[#7D6B88]">
                            📷 {images.length}/4
                          </span>
                          {canEdit && images.length < 4 && (
                            <label className="cartoon-btn px-2.5 py-1 rounded-full bg-[#F3E8FF] hover:bg-[#E9D5FF] text-[#6B21A8] border border-[#D8B4FE] text-[11px] font-extrabold cursor-pointer inline-flex items-center gap-1">
                              {isUploading ? (
                                <>
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                  <span>อัปโหลด...</span>
                                </>
                              ) : (
                                <>
                                  <ImagePlus className="w-3 h-3" />
                                  <span>+ เพิ่มรูป</span>
                                </>
                              )}
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                disabled={isUploading}
                                className="hidden"
                                onChange={(e) => {
                                  const files = e.target.files;
                                  void handleUploadTopicImages(
                                    item.id,
                                    item.topicKey,
                                    topicLabel,
                                    files
                                  );
                                  e.target.value = "";
                                }}
                              />
                            </label>
                          )}
                        </div>
                      </div>

                      {entries.length > 0 && (
                        <div className="space-y-1.5">
                          {entries.map((en) => (
                            <div
                              key={en.id}
                              className="text-xs sm:text-[13px] text-[#4A3B52] bg-[#FAF7FD] rounded-xl px-2.5 py-1.5 flex flex-wrap items-center gap-1.5"
                            >
                              {en.text && (
                                <span className="break-words">{en.text}</span>
                              )}
                              {en.url && (
                                <a
                                  href={en.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E0F2FE] text-[#0284C7] hover:underline font-bold text-[11px]"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>เปิดลิงก์</span>
                                </a>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {images.length > 0 && (
                        <div className="grid grid-cols-4 gap-1.5 sm:gap-2 pt-0.5">
                          {images.map((imgUrl, idx) => (
                            <div
                              key={`${item.id}-detail-img-${idx}`}
                              className="relative aspect-square rounded-xl overflow-hidden border border-[#FFD6E8] bg-[#FFFDF9] group"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={imgUrl}
                                alt=""
                                className="w-full h-full object-cover cursor-zoom-in group-hover:scale-105 transition-transform"
                                onClick={() =>
                                  setLightbox({ urls: images, index: idx })
                                }
                              />
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveTopicImage(item.id, idx);
                                  }}
                                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 hover:bg-black/90 text-white text-xs font-bold flex items-center justify-center cursor-pointer opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                                  title="ลบรูปนี้"
                                  aria-label="ลบรูปนี้"
                                >
                                  ×
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quiet Bottom Meta & Vote Strip */}
          <div className="border-t border-dashed border-[#F0E2EC] pt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7D6B88]">
            <div className="flex items-center gap-1.5 min-w-0">
              {place.addedBy?.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={place.addedBy.avatarUrl}
                  alt=""
                  className="w-4 h-4 rounded-full object-cover border border-[#FFD6E8] shrink-0"
                />
              ) : (
                <User className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">
                เพิ่มโดย {place.addedBy?.displayName || "สมาชิก"}
                {createdLabel ? ` • ${createdLabel}` : ""}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {voters.length > 0 && (
                <span className="text-[11px] text-[#7D6B88] truncate max-w-[140px]">
                  {voters.map((v) => v.name).join(", ")}
                </span>
              )}
              <button
                type="button"
                data-ui-sound={hasVoted ? "heart-off" : "heart-on"}
                onClick={() => onToggleVote(place.id)}
                className={`cartoon-btn px-2.5 py-1 rounded-full border text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                  hasVoted
                    ? "bg-[#FFE3EC] border-[#FF8FAB] text-[#D6336C]"
                    : "bg-[#FFFDF9] border-[#E8D5E5] text-[#6E5A78]"
                }`}
              >
                <Heart
                  className={`w-3 h-3 ${hasVoted ? "fill-[#FF477E]" : ""}`}
                />
                <span>{voters.length}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Image Lightbox with Swipe/Drag, Keyboard & High-Contrast Arrows */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4 select-none touch-pan-y"
          onClick={(e) => {
            e.stopPropagation();
            setLightbox(null);
          }}
          onPointerDown={(e) => {
            lightboxPointerStartX.current = e.clientX;
          }}
          onPointerUp={(e) => {
            if (lightboxPointerStartX.current === null || lightbox.urls.length <= 1) {
              lightboxPointerStartX.current = null;
              return;
            }
            const diff = e.clientX - lightboxPointerStartX.current;
            lightboxPointerStartX.current = null;
            if (Math.abs(diff) < 35) return;
            e.stopPropagation();
            if (diff < 0) {
              setLightbox((prev) =>
                prev ? { ...prev, index: (prev.index + 1) % prev.urls.length } : null
              );
            } else {
              setLightbox((prev) =>
                prev
                  ? {
                      ...prev,
                      index: (prev.index - 1 + prev.urls.length) % prev.urls.length,
                    }
                  : null
              );
            }
          }}
        >
          <button
            type="button"
            data-ui-sound="close"
            onClick={(e) => {
              e.stopPropagation();
              setLightbox(null);
            }}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-black/75 hover:bg-black/90 text-white border-2 border-white/85 shadow-lg flex items-center justify-center cursor-pointer"
            aria-label="ปิดรูป"
          >
            <X className="w-5 h-5" />
          </button>

          {lightbox.urls.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightbox((prev) =>
                  prev
                    ? {
                        ...prev,
                        index:
                          (prev.index - 1 + prev.urls.length) % prev.urls.length,
                      }
                    : null
                );
              }}
              className="absolute left-3 sm:left-5 w-11 h-11 rounded-full bg-black/75 hover:bg-black/90 text-white border-2 border-white/85 shadow-lg flex items-center justify-center cursor-pointer"
              aria-label="รูปก่อนหน้า"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
          )}

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightbox.urls[lightbox.index]}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[88vh] rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />

          {lightbox.urls.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightbox((prev) =>
                    prev
                      ? { ...prev, index: (prev.index + 1) % prev.urls.length }
                      : null
                  );
                }}
                className="absolute right-3 sm:right-5 w-11 h-11 rounded-full bg-black/75 hover:bg-black/90 text-white border-2 border-white/85 shadow-lg flex items-center justify-center cursor-pointer"
                aria-label="รูปถัดไป"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
              <div className="absolute bottom-4 px-3.5 py-1 rounded-full bg-black/75 border border-white/40 text-white text-xs font-bold">
                {lightbox.index + 1} / {lightbox.urls.length}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
