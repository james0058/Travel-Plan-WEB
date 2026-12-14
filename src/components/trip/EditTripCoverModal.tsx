"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { TravelBearMascot } from "@/components/cartoon/Mascots";
import CoverImagePicker from "@/components/trip/CoverImagePicker";
import type { Trip } from "@/types/trip";

interface EditTripCoverModalProps {
  trip: Trip;
  onClose: () => void;
  onSave: (nextCoverUrl: string) => void;
}

export default function EditTripCoverModal({
  trip,
  onClose,
  onSave,
}: EditTripCoverModalProps) {
  const [coverUrl, setCoverUrl] = useState(trip.coverGifUrl || "");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(coverUrl.trim());
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#4A3B52]/50 p-4 overscroll-contain">
      <div className="cartoon-card w-full max-w-md bg-[#FFFDF9] p-5 sm:p-6 animate-pop-in">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="text-2xl">🖼️</span>
            <h2 className="text-lg font-bold text-[#4A3B52]">แก้ไขรูปปกทริป</h2>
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-col items-center gap-2 py-2 rounded-2xl bg-[#FFF9F0] border-2 border-[#FFD6E8]">
            <div className="w-24 h-24 rounded-2xl border-2 border-white shadow-sm overflow-hidden bg-[#FFF3B0] flex items-center justify-center">
              {coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={coverUrl}
                  alt={trip.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <TravelBearMascot className="w-20 h-20" />
              )}
            </div>
            <p className="text-xs font-bold text-[#5C4B66] truncate max-w-[260px]">
              {trip.title}
            </p>
          </div>

          <CoverImagePicker value={coverUrl} onChange={setCoverUrl} />

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              data-ui-sound="cancel"
              onClick={onClose}
              className="cartoon-btn px-4 py-2 rounded-xl border-2 border-[#E5D4FF] bg-[#FFF9FC] hover:bg-[#F8EDFF] shadow-[0_3px_0_#D8B4FE] text-xs font-bold text-[#6E5A78] cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="cartoon-btn px-5 py-2 rounded-xl bg-[#FF8FAB] text-white font-bold text-sm border-2 border-[#E05780] shadow-[0_3px_0_#E05780] cursor-pointer"
            >
              บันทึกรูปปก
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
