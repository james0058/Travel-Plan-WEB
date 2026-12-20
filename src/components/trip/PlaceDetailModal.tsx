"use client";

import React, { useMemo, useState } from "react";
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
import { formatTripDayDate } from "@/lib/utils/trip-dates";
import { compressAndUploadImage } from "@/lib/utils/upload-image";
import type { Place, Trip, TripExpense, TripMember } from "@/types/trip";

interface PlaceDetailModalProps {
  place: Place;
  trip: Trip;
  members: TripMember[];
  expenses: TripExpense[];
  currentUserId: string;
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

export default function PlaceDetailModal({
  place,
  trip,
  members,
  expenses,
  currentUserId,
  canEdit,
  onClose,
  onEdit,
  onToggleVote,
  onUpdatePlace,
}: PlaceDetailModalProps) {
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [uploadingTopicId, setUploadingTopicId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [copiedCoords, setCopiedCoords] = useState(false);

  const cat = PLACE_CATEGORIES[place.category];
  const dayDate =
    place.dayNumber !== null
      ? formatTripDayDate(trip.startDate, place.dayNumber, { withWeekday: true })
      : "";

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

  const hasVoted = place.voterIds.includes(currentUserId);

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
    setUploadError(null);
    setUploadingTopicId(topicId);
    try {
      const results = await Promise.all(
        picked.map((file) => compressAndUploadImage(file, topicKey))
      );
      const uploaded = results
        .map((r) => r.url)
        .filter((u): u is string => Boolean(u));
      const firstError = results.find((r) => !r.url && r.error)?.error;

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
      if (firstError) {
        setUploadError(firstError);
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
      className="fixed inset-0 z-50 bg-black/25 backdrop-blur-[1px] flex items-end md:items-stretch md:justify-end"
      onClick={onClose}
    >
      <div
        className="cartoon-card w-full md:w-[460px] lg:w-[500px] max-h-[90vh] md:max-h-none md:h-full flex flex-col overflow-hidden bg-[#FFFDF9] border-t-2 md:border-t-0 md:border-l-2 border-[#FFD6E8] rounded-t-3xl md:rounded-none md:rounded-l-3xl shadow-2xl animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div className="md:hidden pt-2 pb-0.5 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-[#E8D5E5]" />
        </div>

        {/* Sticky Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-[#F5D0E2] flex items-center justify-between gap-3 shrink-0 bg-[#FFFDF9]">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-extrabold text-[#4A3B52] truncate">
              {safeDecodeText(place.name)}
            </h3>
            <span className="text-[11px] font-semibold text-[#7D6B88] opacity-75">
              {cat.labelTh}
            </span>
          </div>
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

        {/* Single-Column Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Cover Banner (only if iconUrl exists) */}
          {place.iconUrl && (
            <div className="w-full h-40 sm:h-44 rounded-2xl overflow-hidden border border-[#FFD6E8] bg-[#FFF3B0]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={place.iconUrl}
                alt={safeDecodeText(place.name)}
                className="w-full h-full object-cover cursor-zoom-in hover:scale-[1.02] transition-transform"
                onClick={() =>
                  setLightbox({ urls: [place.iconUrl!], index: 0 })
                }
              />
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

          {/* Extra Info Items + Unified 4-Slot Image Grid */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-[#5B328A] flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[#A855F7]" />
                <span>ข้อมูลเพิ่มเติม & รูปประกอบ</span>
              </p>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEdit(place);
                  }}
                  className="text-[11px] font-extrabold text-[#6B21A8] hover:underline cursor-pointer"
                >
                  + เพิ่มหัวข้อใหม่
                </button>
              )}
            </div>

            {uploadError && (
              <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 flex items-center justify-between gap-2 text-xs text-[#991B1B]">
                <span>{uploadError}</span>
                <button
                  type="button"
                  onClick={() => setUploadError(null)}
                  className="font-bold hover:underline shrink-0 cursor-pointer"
                >
                  ปิด
                </button>
              </div>
            )}

            {extraItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D8B4FE] bg-[#FAF5FF]/60 p-4 text-center space-y-2">
                <p className="text-xs text-[#7D6B88]">
                  ยังไม่มีหัวข้อข้อมูลเพิ่มเติม (เช่น ราคาตั๋ว, โปรโมชัน, ลิงก์จอง, รูปประกอบ)
                </p>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEdit(place);
                    }}
                    className="cartoon-btn px-3 py-1.5 rounded-full bg-[#F3E8FF] hover:bg-[#E9D5FF] text-[#6B21A8] border border-[#D8B4FE] text-xs font-extrabold cursor-pointer"
                  >
                    + เพิ่มหัวข้อใหม่
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {extraItems.map((item) => {
                  const entries = getPlaceExtraEntries(item);
                  const images = item.imageUrls || [];
                  const isUploading = uploadingTopicId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[#EDE2FF] bg-white p-3.5 space-y-2.5 shadow-xs"
                    >
                      {/* Topic Header */}
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs sm:text-sm font-extrabold text-[#5B328A]">
                          {getCanonicalTopicLabel(item.topicKey, item.label)}
                        </p>
                        <span className="text-[11px] font-bold text-[#7D6B88]">
                          📷 {images.length}/4
                        </span>
                      </div>

                      {/* Topic Text & URL Entries */}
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

                      {/* Unified 4-Slot Image Grid (2x2 mobile / 4-in-a-row desktop) */}
                      {(images.length > 0 || canEdit) && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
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
                                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 hover:bg-black/90 text-white text-xs font-bold flex items-center justify-center cursor-pointer"
                                  title="ลบรูปนี้"
                                  aria-label="ลบรูปนี้"
                                >
                                  ×
                                </button>
                              )}
                            </div>
                          ))}

                          {canEdit && images.length < 4 && (
                            <label className="aspect-square rounded-xl border-2 border-dashed border-[#D8B4FE] bg-[#FAF5FF] hover:bg-[#F3E8FF] text-[#6B21A8] flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors">
                              {isUploading ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  <span className="text-[10px] font-bold">
                                    อัปโหลด...
                                  </span>
                                </>
                              ) : (
                                <>
                                  <ImagePlus className="w-4 h-4" />
                                  <span className="text-[11px] font-extrabold">
                                    + เพิ่มรูป
                                  </span>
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
                                    files
                                  );
                                  e.target.value = "";
                                }}
                              />
                            </label>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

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

        {/* Sticky Bottom Footer */}
        {canEdit && (
          <div className="px-4 sm:px-5 py-3 border-t border-[#F5D0E2] bg-[#FFFDF9] flex items-center justify-end shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(place);
              }}
              className="cartoon-btn px-4 py-2 rounded-full bg-[#FFF3B0] hover:bg-[#FDE68A] text-[#7A5400] border border-[#FFD166] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>แก้ไขข้อมูลสถานที่</span>
            </button>
          </div>
        )}
      </div>

      {/* Fullscreen Image Lightbox with Prev / Next */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[60] bg-black/88 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            data-ui-sound="close"
            onClick={() => setLightbox(null)}
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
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
              className="absolute left-3 sm:left-5 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              aria-label="รูปก่อนหน้า"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
          )}

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightbox.urls[lightbox.index]}
            alt=""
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
                className="absolute right-3 sm:right-5 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
                aria-label="รูปถัดไป"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
              <div className="absolute bottom-4 px-3 py-1 rounded-full bg-black/60 text-white text-xs font-bold">
                {lightbox.index + 1} / {lightbox.urls.length}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
