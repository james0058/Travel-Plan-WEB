"use client";

import React, { useState } from "react";
import { Calendar, Edit3, ExternalLink, MapPin, X } from "lucide-react";
import { PLACE_CATEGORIES } from "@/lib/constants/categories";
import { safeDecodeText } from "@/lib/utils/decode-text";
import {
  getCanonicalTopicLabel,
  getPlaceExtraEntries,
} from "@/lib/constants/place-extra-topics";
import { formatTripDayDate } from "@/lib/utils/trip-dates";
import type { Place, Trip } from "@/types/trip";

interface PlaceDetailModalProps {
  place: Place;
  trip: Trip;
  canEdit: boolean;
  onClose: () => void;
  onEdit: (place: Place) => void;
}

export default function PlaceDetailModal({
  place,
  trip,
  canEdit,
  onClose,
  onEdit,
}: PlaceDetailModalProps) {
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const cat = PLACE_CATEGORIES[place.category];
  const dayDate =
    place.dayNumber !== null
      ? formatTripDayDate(trip.startDate, place.dayNumber, { withWeekday: true })
      : "";
  const extraItems = (place.extraInfo || []).filter(
    (item) => getPlaceExtraEntries(item).length > 0 || (item.imageUrls?.length || 0) > 0
  );

  return (
    <div className="fixed inset-0 z-50 bg-[#4A3B52]/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="cartoon-card w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden bg-[#FFFDF9] border-2 border-[#FFD6E8] animate-pop-in">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#F5D0E2] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-lg shrink-0">{cat.emoji}</span>
            <h3 className="text-sm sm:text-base font-extrabold text-[#4A3B52] truncate">
              {safeDecodeText(place.name)}
            </h3>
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

        {/* Scrollable Content */}
        <div className="p-4 overflow-y-auto space-y-4">
          {place.iconUrl && (
            <div className="w-full h-44 sm:h-52 rounded-2xl overflow-hidden border border-[#FFD6E8] bg-[#FFF3B0]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={place.iconUrl}
                alt={safeDecodeText(place.name)}
                className="w-full h-full object-cover cursor-zoom-in"
                onClick={() => setLightboxUrl(place.iconUrl!)}
              />
            </div>
          )}

          {/* Meta badges */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="px-2.5 py-1 rounded-full bg-[#FFF0F6] border border-[#FFD6E8] text-[#9D2B54]">
              {cat.labelTh}
            </span>
            {place.dayNumber !== null ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E0F2FE] border border-[#BCE0FD] text-[#075985]">
                <Calendar className="w-3.5 h-3.5" />
                Day {place.dayNumber}
                {dayDate ? ` (${dayDate})` : ""}
                {place.startTime ? ` • ${place.startTime}${place.endTime ? `–${place.endTime}` : ""}` : ""}
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-full bg-[#EDE2FF] border border-[#D8B4FE] text-[#5B328A]">
                รอลงแพลน
              </span>
            )}
            {(place.districtName || place.provinceName) && (
              <span className="inline-flex items-center gap-1 text-[#7D6B88]">
                <MapPin className="w-3.5 h-3.5" />
                {[place.districtName, place.provinceName].filter(Boolean).join(", ")}
              </span>
            )}
          </div>

          {place.description && (
            <p className="text-xs sm:text-sm text-[#5C4B66] bg-[#FFF9F0] border border-[#F5D0E2]/70 rounded-2xl p-3 whitespace-pre-wrap">
              {place.description}
            </p>
          )}

          {/* Extra Info Items + Images */}
          {extraItems.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs font-extrabold text-[#9D2B54]">
                ✨ ข้อมูลเพิ่มเติม
              </p>
              {extraItems.map((item) => {
                const entries = getPlaceExtraEntries(item);
                const images = item.imageUrls || [];
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-[#EDE2FF] bg-white p-3 space-y-2"
                  >
                    <p className="text-xs font-extrabold text-[#5B328A]">
                      {getCanonicalTopicLabel(item.topicKey, item.label)}
                    </p>
                    {entries.length > 0 && (
                      <div className="space-y-1">
                        {entries.map((en) => (
                          <div key={en.id} className="text-xs text-[#4A3B52] flex flex-wrap items-center gap-1.5">
                            {en.text && <span>{en.text}</span>}
                            {en.url && (
                              <a
                                href={en.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#0284C7] hover:underline font-bold"
                              >
                                <ExternalLink className="w-3 h-3" />
                                เปิดลิงก์
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {images.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                        {images.map((imgUrl, idx) => (
                          <button
                            key={`${item.id}-detail-img-${idx}`}
                            type="button"
                            onClick={() => setLightboxUrl(imgUrl)}
                            className="aspect-square rounded-xl overflow-hidden border border-[#FFD6E8] bg-[#FFFDF9] cursor-zoom-in hover:brightness-95 transition"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={imgUrl}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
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
                className="cartoon-btn px-3.5 py-2 rounded-full bg-[#FFF3B0] hover:bg-[#FDE68A] text-[#7A5400] border border-[#FFD166] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>แก้ไขสถานที่</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Fullscreen Image Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            data-ui-sound="close"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            aria-label="ปิดรูป"
          >
            <X className="w-5 h-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxUrl}
            alt=""
            className="max-w-full max-h-[90vh] rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
