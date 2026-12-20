"use client";

import React from "react";
import { Trash2 } from "lucide-react";

interface ConfirmDeleteModalProps {
  title: string;
  description: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDeleteModal({
  title,
  description,
  onConfirm,
  onCancel,
}: ConfirmDeleteModalProps) {
  return (
    <div
      className="fixed inset-0 z-[70] bg-black/45 flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        className="cartoon-card w-full max-w-sm rounded-3xl bg-[#FFFDF9] border-2 border-[#FFD6E8] p-5 space-y-4 animate-pop-in text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-11 h-11 rounded-2xl bg-[#FFE3EC] text-[#D6336C] mx-auto flex items-center justify-center">
          <Trash2 className="w-5 h-5" />
        </div>

        <div className="space-y-1.5">
          <h3 className="text-base font-extrabold text-[#4A3B52]">{title}</h3>
          <p className="text-xs sm:text-sm text-[#6E5A78] leading-relaxed">
            {description}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            data-ui-sound="close"
            onClick={onCancel}
            className="cartoon-btn py-2 rounded-full bg-white hover:bg-[#FFF5FA] border-2 border-[#E8D5E5] text-xs sm:text-sm font-extrabold text-[#6E5A78] cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="cartoon-btn py-2 rounded-full bg-[#FF5D8F] hover:bg-[#E04376] border-2 border-[#D6336C] shadow-[0_3px_0_#D6336C] text-xs sm:text-sm font-extrabold text-white cursor-pointer"
          >
            ตกลง
          </button>
        </div>
      </div>
    </div>
  );
}
