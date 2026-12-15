"use client";

import React, { useState } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import FormModalShell from "@/components/ui/FormModalShell";
import type { Trip } from "@/types/trip";

interface DeleteTripModalProps {
  trip: Trip;
  onClose: () => void;
  onConfirmDelete: () => void;
}

export default function DeleteTripModal({
  trip,
  onClose,
  onConfirmDelete,
}: DeleteTripModalProps) {
  const [confirmText, setConfirmText] = useState("");
  const isMatched = confirmText.trim() === trip.title.trim();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMatched) return;
    onConfirmDelete();
    onClose();
  };

  const isDirty = confirmText.trim().length > 0;

  return (
    <FormModalShell
      title={<span className="text-[#9D2B54]">ลบทริป</span>}
      icon={
        <span className="w-9 h-9 rounded-2xl bg-[#FFE3EC] text-[#D6336C] flex items-center justify-center">
          <AlertTriangle className="w-5 h-5" />
        </span>
      }
      formId="delete-trip-form"
      isDirty={isDirty}
      onClose={onClose}
      submitLabel={
        <>
          <Trash2 className="w-4 h-4" />
          ลบทริปถาวร
        </>
      }
      submitDisabled={!isMatched}
      submitVariant="danger"
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="p-3 rounded-2xl bg-[#FFF5F7] border-2 border-[#FF8FAB] space-y-1 text-xs text-[#7D2444]">
          <p className="font-bold">
            ข้อมูลทั้งหมดของทริปนี้จะถูกลบถาวร (เฉพาะหัวหน้าทริปเท่านั้นที่ลบได้)
          </p>
          <p>
            พิมพ์ชื่อทริป:{" "}
            <strong className="font-extrabold text-[#4A3B52] select-all">
              {trip.title}
            </strong>
          </p>
        </div>

        <form id="delete-trip-form" onSubmit={handleSubmit} className="space-y-3">
          <input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={trip.title}
            autoFocus
            className="w-full px-3.5 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-sm font-bold text-[#4A3B52] focus:outline-none focus:border-[#FF5D8F]"
          />
        </form>
      </div>
    </FormModalShell>
  );
}
