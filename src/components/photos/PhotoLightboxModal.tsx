"use client";

import React, { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Heart,
  MapPin,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type { Place, TripMember, TripPhoto, UserProfile } from "@/types/trip";

interface PhotoLightboxModalProps {
  photo: TripPhoto;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  places: Place[];
  members: TripMember[];
  currentUser?: UserProfile | null;
  canEdit?: boolean;
  canDelete?: boolean;
  shareToken?: string;
  allowDownload?: boolean;
  onVote?: (photoId: string) => void;
  onToggleHide?: (photoId: string) => void;
  onToggleTag?: (photoId: string, targetUserId: string) => void;
  onAssignPlace?: (photoId: string, placeId: string | null) => void;
  onUpdateCaption?: (photoId: string, caption: string) => void;
  onDelete?: (photoId: string) => void;
  onClose: () => void;
}

export default function PhotoLightboxModal({
  photo,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  places,
  members,
  currentUser,
  canEdit = false,
  canDelete = false,
  shareToken,
  allowDownload = true,
  onVote,
  onToggleHide,
  onToggleTag,
  onAssignPlace,
  onUpdateCaption,
  onDelete,
  onClose,
}: PhotoLightboxModalProps) {
  const [captionDraft, setCaptionDraft] = useState(photo.caption || "");
  const [imgFailed, setImgFailed] = useState(false);

  const previewUrl = shareToken
    ? `/api/drive-photo/${encodeURIComponent(photo.id)}?size=w1600&shareToken=${encodeURIComponent(shareToken)}`
    : `/api/drive-photo/${encodeURIComponent(photo.id)}?size=w1600&userId=${encodeURIComponent(currentUser?.id || "")}`;

  const downloadUrl = shareToken
    ? `/api/drive-photo/${encodeURIComponent(photo.id)}?download=1&shareToken=${encodeURIComponent(shareToken)}`
    : `/api/drive-photo/${encodeURIComponent(photo.id)}?download=1&userId=${encodeURIComponent(currentUser?.id || "")}`;

  const voted = currentUser ? photo.voterIds.includes(currentUser.id) : false;
  const matchedPlace = photo.placeId
    ? places.find((p) => p.id === photo.placeId)
    : null;

  return (
    <div className="fixed inset-0 z-50 bg-[#2D2235]/80 flex items-center justify-center p-2 sm:p-5">
      <div className="cartoon-card w-full max-w-5xl bg-[#FFFDF9] overflow-hidden grid lg:grid-cols-12 max-h-[94vh] animate-pop-in">
        {/* Image Stage */}
        <div className="lg:col-span-8 bg-[#1E1724] relative flex items-center justify-center min-h-[280px] sm:min-h-[460px] max-h-[60vh] lg:max-h-[92vh]">
          {imgFailed ? (
            <div className="text-center p-6 space-y-2 text-[#F5D0E2]">
              <p className="text-3xl">🖼️</p>
              <p className="text-sm font-bold">
                ไฟล์ไม่อยู่ใน Google Drive ของเจ้าของหรือสิทธิ์ถูกยกเลิก
              </p>
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={photo.fileName}
              onError={() => setImgFailed(true)}
              className="max-w-full max-h-full object-contain select-none"
            />
          )}

          {hasPrev && (
            <button
              type="button"
              onClick={onPrev}
              aria-label="รูปก่อนหน้า"
              className="cartoon-btn absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-[#4A3B52] border-2 border-[#FFD6E8] shadow flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          {hasNext && (
            <button
              type="button"
              onClick={onNext}
              aria-label="รูปถัดไป"
              className="cartoon-btn absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-[#4A3B52] border-2 border-[#FFD6E8] shadow flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Details & Curation Sidebar */}
        <div className="lg:col-span-4 p-4 sm:p-5 flex flex-col justify-between gap-4 overflow-y-auto max-h-[34vh] lg:max-h-[92vh]">
          <div className="space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-[#4A3B52] truncate">
                  {photo.fileName}
                </p>
                <p className="text-[11px] text-[#7D6B88]">
                  โดย {photo.uploaderName || "เพื่อนร่วมทริป"}
                  {photo.takenAt
                    ? ` • ${new Date(photo.takenAt).toLocaleString("th-TH", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}`
                    : ""}
                </p>
                {photo.cameraModel && (
                  <p className="text-[10px] text-[#9E8EA8]">
                    📷 {photo.cameraModel}
                  </p>
                )}
              </div>
              <button
                type="button"
                data-ui-sound="cancel"
                aria-label="ปิดหน้าต่าง"
                onClick={onClose}
                className="cartoon-btn w-8 h-8 rounded-full bg-[#FFE3EC] hover:bg-[#FFD6E8] border-2 border-[#FFB5CC] shadow-[0_2px_0_#FF8FAB] text-[#9D2B54] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap gap-2">
              {onVote && (
                <button
                  type="button"
                  data-ui-sound={voted ? "heart-off" : "heart-on"}
                  onClick={() => onVote(photo.id)}
                  className={`cartoon-btn px-3 py-1.5 rounded-full border-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                    voted
                      ? "bg-[#FFE3EC] border-[#FF8FAB] text-[#D6336C]"
                      : "bg-white border-[#E8D5E5] text-[#6E5A78]"
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${voted ? "fill-[#FF477E]" : ""}`}
                  />
                  <span>{photo.voterIds.length} ถูกใจ</span>
                </button>
              )}

              {canEdit && onToggleHide && (
                <button
                  type="button"
                  data-ui-sound={photo.isHidden ? "tick-on" : "tick-off"}
                  onClick={() => onToggleHide(photo.id)}
                  className={`cartoon-btn px-3 py-1.5 rounded-full border-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    photo.isHidden
                      ? "bg-[#FFF3B0] border-[#FFD166] text-[#7A4E00]"
                      : "bg-white border-[#E5D4FF] text-[#6E5A78]"
                  }`}
                >
                  {photo.isHidden ? (
                    <>
                      <Eye className="w-3.5 h-3.5" /> เลิกซ่อน
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3.5 h-3.5" /> ซ่อนรูป
                    </>
                  )}
                </button>
              )}

              {canDelete && onDelete && (
                <button
                  type="button"
                  data-ui-sound="cancel"
                  onClick={() => onDelete(photo.id)}
                  className="cartoon-btn px-3 py-1.5 rounded-full bg-[#FFE3EC] border-2 border-[#FFB5CC] text-[#9D2B54] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  ลบ
                </button>
              )}
            </div>

            {/* Place assignment */}
            <div className="p-3 rounded-2xl bg-[#EEF7FF] border border-[#BCE0FD] space-y-1.5">
              <p className="text-[11px] font-extrabold text-[#075985] flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                สถานที่ในทริป
              </p>
              {canEdit && onAssignPlace ? (
                <select
                  value={photo.placeId || ""}
                  onChange={(e) => onAssignPlace(photo.id, e.target.value || null)}
                  className="w-full px-2.5 py-1.5 rounded-xl border border-[#7CC6FE] bg-white text-xs font-bold text-[#4A3B52]"
                >
                  <option value="">📌 ยังไม่ระบุสถานที่</option>
                  {places.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.dayNumber ? `Day ${p.dayNumber}: ` : ""}
                      {p.name}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-xs font-bold text-[#4A3B52]">
                  {matchedPlace ? matchedPlace.name : "ยังไม่ระบุสถานที่"}
                </p>
              )}
            </div>

            {/* Friend Tagging */}
            {members.length > 0 && (
              <div className="p-3 rounded-2xl bg-[#FFF7FB] border border-[#FFD6E8] space-y-1.5">
                <p className="text-[11px] font-extrabold text-[#9D2B54] flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  แท็กเพื่อนในรูป (@ฉัน / เพื่อน)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {members.map((m) => {
                    const tagged = photo.taggedUserIds.includes(m.userId);
                    return (
                      <button
                        key={m.userId}
                        type="button"
                        disabled={!canEdit || !onToggleTag}
                        data-ui-sound={tagged ? "tick-off" : "tick-on"}
                        onClick={() => onToggleTag?.(photo.id, m.userId)}
                        className={`px-2.5 py-1 rounded-full border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                          tagged
                            ? "bg-[#FF8FAB] border-[#E05780] text-white"
                            : "bg-white border-[#F0D9E8] text-[#6E5A78]"
                        }`}
                      >
                        {tagged ? "✓ " : ""}
                        {m.profile.displayName}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Caption */}
            {canEdit && onUpdateCaption ? (
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={captionDraft}
                  onChange={(e) => setCaptionDraft(e.target.value)}
                  placeholder="เขียนแคปชันสั้นๆ..."
                  className="flex-1 px-3 py-1.5 rounded-xl border border-[#F0D9E8] text-xs font-medium"
                />
                <button
                  type="button"
                  onClick={() => onUpdateCaption(photo.id, captionDraft)}
                  className="cartoon-btn px-3 py-1.5 rounded-xl bg-[#EDE2FF] border border-[#B185DB] text-[#5B328A] text-xs font-bold cursor-pointer"
                >
                  บันทึก
                </button>
              </div>
            ) : (
              photo.caption && (
                <p className="text-xs text-[#5C4B66] bg-white p-2.5 rounded-xl border border-[#F0D9E8]">
                  {photo.caption}
                </p>
              )
            )}
          </div>

          {allowDownload && (
            <a
              href={downloadUrl}
              download={photo.fileName}
              className="cartoon-btn w-full py-2.5 px-4 rounded-2xl bg-[#B8F2E6] border-2 border-[#10B981] shadow-[0_3px_0_#059669] text-[#065F46] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              ดาวน์โหลดไฟล์ต้นฉบับ 100%
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
