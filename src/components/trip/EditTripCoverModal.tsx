"use client";

import React, { useState } from "react";
import { TravelBearMascot } from "@/components/cartoon/Mascots";
import CoverImagePicker from "@/components/trip/CoverImagePicker";
import FormModalShell from "@/components/ui/FormModalShell";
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

  const isDirty = coverUrl.trim() !== (trip.coverGifUrl || "").trim();

  return (
    <FormModalShell
      title="แก้ไขรูปปกทริป"
      icon={<span className="text-2xl">🖼️</span>}
      formId="edit-trip-cover-form"
      isDirty={isDirty}
      onClose={onClose}
      submitLabel="บันทึกรูปปก"
      maxWidthClass="max-w-md"
    >
      <form id="edit-trip-cover-form" onSubmit={handleSubmit} className="space-y-4">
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

      </form>
    </FormModalShell>
  );
}
