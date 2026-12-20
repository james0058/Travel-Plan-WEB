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
          avatarUrl: found?.profile.avatarUrl,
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
    setUploadingTopicId(topicId);
    try {
      const results = await Promise.all(
        picked.map((file) => compressAndUploadImage(file, topicKey))
      );
      const uploaded = results.filter((u): u is string => Boolean(u));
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

  return (
    <div
      className="fixed inset-0 z-50 bg-[#4A3B52]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="cartoon-card w-full sm:max-w-3xl max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden bg-[#FFFDF9] border-2 border-[#FFD6E8] rounded-t-3xl sm:rounded-3xl animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#F5D0E2] flex items-center justify-between gap-3 shrink-0 bg-[#FFFDF9]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              style={{ backgroundColor: cat.bgHex, borderColor: cat.borderHex }}
              className="dark-cat-avatar w-9 h-9 rounded-2xl border-2 flex items-center justify-center text-lg shrink-0"
            >
              {place.customEmoji || cat.emoji}
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-[#4A3B52] truncate">
                {safeDecodeText(place.name)}
              </h3>
              <p className="text-[11px] font-bold text-[#7D6B88] truncate">
                {cat.labelTh}
                {place.provinceName || place.countryName
                  ? ` • ${[place.districtName, place.provinceName || place.countryName]
                      .filter(Boolean)
                      .join(", ")}`
                  : ""}
              </p>
            </div>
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

        {/* Scrollable Body (1 col on mobile, 2 cols on md+ desktop) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="flex flex-col md:flex-row gap-4 sm:gap-5">
            {/* Left Column: Cover + Schedule + Location + Votes + Author */}
            <div className="w-full md:w-72 shrink-0 space-y-3">
              {/* Cover Image or Hero Placeholder */}
              {place.iconUrl ? (
                <div className="w-full h-44 sm:h-48 rounded-2xl overflow-hidden border-2 border-[#FFD6E8] bg-[#FFF3B0]">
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
              ) : (
                <div
                  style={{ backgroundColor: cat.bgHex, borderColor: cat.borderHex }}
                  className="dark-cat-avatar w-full h-28 sm:h-32 rounded-2xl border-2 flex flex-col items-center justify-center gap-1"
                >
                  <span className="text-4xl">{place.customEmoji || cat.emoji}</span>
                  <span
                    style={{ color: cat.textHex }}
                    className="text-xs font-extrabold"
                  >
                    {cat.labelTh}
                  </span>
                </div>
              )}

              {/* Schedule Info Card */}
              <div className="rounded-2xl border border-[#BCE0FD] bg-[#F0F9FF] p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#075985]">
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {place.dayNumber !== null
                      ? `Day ${place.dayNumber}${dayDate ? ` (${dayDate})` : ""}`
                      : "รอลงแพลน (Wishlist)"}
                  </span>
                </div>
                {(place.startTime || place.endTime) && (
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#0369A1]">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      เวลา {place.startTime || "--:--"}
                      {place.endTime ? ` – ${place.endTime} น.` : " น."}
                    </span>
                  </div>
                )}
              </div>

              {/* Location & GPS Coordinates Card */}
              <div className="rounded-2xl border border-[#F5D0E2] bg-white p-3 space-y-2">
                <div className="flex items-start gap-1.5 text-xs text-[#4A3B52]">
                  <MapPin className="w-3.5 h-3.5 text-[#FF5D8F] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="font-extrabold">
                      {[place.districtName, place.provinceName, place.countryName]
                        .filter(Boolean)
                        .join(", ") || "ไม่ระบุพื้นที่"}
                    </p>
                    <p className="text-[11px] font-mono text-[#7D6B88] mt-0.5">
                      {place.lat.toFixed(5)}, {place.lng.toFixed(5)}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyCoords}
                    className="px-2.5 py-1 rounded-full bg-[#FAF5FF] hover:bg-[#F3E8FF] border border-[#E9D5FF] text-[#6B21A8] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedCoords ? (
                      <>
                        <Check className="w-3 h-3 text-[#16A34A]" />
                        <span>คัดลอกแล้ว</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>คัดลอกพิกัด</span>
                      </>
                    )}
                  </button>
                  {place.mapsUrl && (
                    <a
                      href={place.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-full bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7CC6FE] text-[#075985] text-[11px] font-extrabold inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Google Maps</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Votes & Added By Card */}
              <div className="rounded-2xl border border-[#F5D0E2] bg-white p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#4A3B52]">
                    ความสนใจ ({voters.length} โหวต)
                  </span>
                  <button
                    type="button"
                    data-ui-sound={hasVoted ? "heart-off" : "heart-on"}
                    onClick={() => onToggleVote(place.id)}
                    className={`cartoon-btn px-2.5 py-1 rounded-full border text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                      hasVoted
                        ? "bg-[#FFE3EC] border-[#FF8FAB] text-[#D6336C]"
                        : "bg-[#FFFDF9] border-[#E8D5E5] text-[#6E5A78]"
                    }`}
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${hasVoted ? "fill-[#FF477E]" : ""}`}
                    />
                    <span>{hasVoted ? "โหวตแล้ว" : "โหวต"}</span>
                  </button>
                </div>

                {voters.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {voters.map((v) => (
                      <span
                        key={v.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFF5FA] border border-[#FFD6E8] text-[11px] font-semibold text-[#5C4B66]"
                      >
                        {v.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={v.avatarUrl}
                            alt=""
                            className="w-3.5 h-3.5 rounded-full object-cover"
                          />
                        ) : (
                          <User className="w-3 h-3 text-[#FF8FAB]" />
                        )}
                        <span className="truncate max-w-[100px]">{v.name}</span>
                      </span>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-dashed border-[#F5D0E2] flex items-center gap-2 text-[11px] text-[#7D6B88]">
                  {place.addedBy?.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={place.addedBy.avatarUrl}
                      alt=""
                      className="w-5 h-5 rounded-full object-cover border border-[#FFD6E8] shrink-0"
                    />
                  ) : (
                    <User className="w-4 h-4 shrink-0" />
                  )}
                  <span className="truncate">
                    เพิ่มโดย{" "}
                    <strong className="text-[#4A3B52]">
                      {place.addedBy?.displayName || "สมาชิก"}
                    </strong>
                    {createdLabel ? ` • ${createdLabel}` : ""}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Column: Description + Linked Expenses + Detailed Extra Info + Image Uploads */}
            <div className="flex-1 min-w-0 space-y-4">
              {/* Description / Notes */}
              <div className="space-y-1.5">
                <p className="text-xs font-extrabold text-[#9D2B54]">
                  📝 รายละเอียด / โน้ตเพิ่มเติม
                </p>
                {place.description ? (
                  <p className="text-xs sm:text-sm text-[#4A3B52] bg-[#FFF9F0] border border-[#F5D0E2]/80 rounded-2xl p-3.5 whitespace-pre-wrap leading-relaxed">
                    {place.description}
                  </p>
                ) : (
                  <p className="text-xs text-[#9C8AA6] italic bg-[#FFFDF9] border border-dashed border-[#E8D5E5] rounded-2xl p-3">
                    ยังไม่มีรายละเอียดเพิ่มเติม
                  </p>
                )}
              </div>

              {/* Linked Expenses */}
              {linkedExpenses.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-extrabold text-[#075985] flex items-center gap-1">
                    <Receipt className="w-3.5 h-3.5" />
                    <span>ค่าใช้จ่ายที่ผูกกับสถานที่นี้ ({linkedExpenses.length})</span>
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

              {/* Extra Info Items + Direct 4-Image Upload per Topic */}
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
                      + จัดการหัวข้อ
                    </button>
                  )}
                </div>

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
                        + เพิ่มข้อมูลเพิ่มเติม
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
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs sm:text-sm font-extrabold text-[#5B328A]">
                              {getCanonicalTopicLabel(item.topicKey, item.label)}
                            </p>
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-bold text-[#7D6B88]">
                                📷 {images.length}/4
                              </span>
                              {canEdit && images.length < 4 && (
                                <label className="cartoon-btn px-2.5 py-1 rounded-full bg-[#F3E8FF] hover:bg-[#E9D5FF] text-[#6B21A8] border border-[#D8B4FE] text-[11px] font-extrabold cursor-pointer inline-flex items-center gap-1">
                                  {isUploading ? (
                                    <>
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                      <span>กำลังอัปโหลด...</span>
                                    </>
                                  ) : (
                                    <>
                                      <ImagePlus className="w-3 h-3" />
                                      <span>เพิ่มรูป</span>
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

                          {/* Topic Images Grid (max 4, responsive 2 cols on mobile, 4 cols on sm+) */}
                          {images.length > 0 && (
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
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Bottom Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-[#F5D0E2] bg-[#FFFDF9] flex flex-wrap items-center justify-end gap-2 shrink-0">
          {place.mapsUrl && (
            <a
              href={place.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="cartoon-btn px-3.5 py-2 rounded-full bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#075985] border border-[#7CC6FE] text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>เปิด Google Maps</span>
            </a>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(place);
              }}
              className="cartoon-btn px-4 py-2 rounded-full bg-[#FFF3B0] hover:bg-[#FDE68A] text-[#7A5400] border border-[#FFD166] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>แก้ไขข้อมูลทั้งหมด</span>
            </button>
          )}
        </div>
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
