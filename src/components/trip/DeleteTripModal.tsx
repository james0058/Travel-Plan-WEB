"use client";

import React, { useState } from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#4A3B52]/50 p-4 overscroll-contain">
      <div className="cartoon-card w-full max-w-md bg-[#FFFDF9] p-5 sm:p-6 animate-pop-in space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-2xl bg-[#FFE3EC] text-[#D6336C] flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </span>
            <h2 className="text-lg font-extrabold text-[#9D2B54]">ลบทริป</h2>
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

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={trip.title}
            autoFocus
            className="w-full px-3.5 py-2 rounded-xl border-2 border-[#F0D9E8] bg-white text-sm font-bold text-[#4A3B52] focus:outline-none focus:border-[#FF5D8F]"
          />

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
              disabled={!isMatched}
              className="cartoon-btn px-4 py-2 rounded-xl bg-[#FF5D8F] text-white font-bold text-xs sm:text-sm border-2 border-[#D6336C] shadow-[0_3px_0_#D6336C] flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-4 h-4" />
              ลบทริปถาวร
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
