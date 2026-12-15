"use client";

import React, { useState } from "react";

interface FormModalShellProps {
  title: React.ReactNode;
  icon?: React.ReactNode;
  formId: string;
  isDirty: boolean;
  onClose: () => void;
  submitLabel: React.ReactNode;
  submitDisabled?: boolean;
  submitVariant?: "pink" | "danger";
  submitSound?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export default function FormModalShell({
  title,
  icon,
  formId,
  isDirty,
  onClose,
  submitLabel,
  submitDisabled = false,
  submitVariant = "pink",
  submitSound,
  maxWidthClass = "max-w-lg",
  children,
}: FormModalShellProps) {
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  const handleCancelClick = () => {
    if (!isDirty) {
      onClose();
      return;
    }
    setConfirmingCancel(true);
  };

  const submitClass =
    submitVariant === "danger"
      ? "cartoon-btn px-5 py-2 rounded-xl bg-[#FF5D8F] text-white font-bold text-xs sm:text-sm border-2 border-[#D6336C] shadow-[0_3px_0_#D6336C] flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
      : "cartoon-btn px-5 py-2 rounded-xl bg-[#FF8FAB] text-white font-bold text-xs sm:text-sm border-2 border-[#E05780] shadow-[0_3px_0_#E05780] flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#4A3B52]/50 p-3 sm:p-4 overscroll-contain">
      <div
        className={`cartoon-card w-full ${maxWidthClass} bg-[#FFFDF9] max-h-[92vh] flex flex-col overflow-hidden animate-pop-in`}
      >
        {/* Part 1: Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-4">
            {icon}
            <h2 className="text-lg sm:text-xl font-bold text-[#4A3B52]">{title}</h2>
          </div>
          {children}
        </div>

        {/* Part 2: Pinned Footer */}
        <div className="shrink-0 px-5 sm:px-6 py-3.5 bg-[#FFF9FC] border-t-2 border-[#F5D6E6]">
          {confirmingCancel ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#9D2B54]">
                ⚠️ มีการแก้ไขที่ยังไม่บันทึก ต้องการยกเลิกใช่ไหม?
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setConfirmingCancel(false)}
                  className="cartoon-btn px-3.5 py-1.5 rounded-xl border-2 border-[#BCE0FD] bg-white text-xs font-bold text-[#075985] cursor-pointer"
                >
                  กรอกต่อ
                </button>
                <button
                  type="button"
                  data-ui-sound="cancel"
                  onClick={onClose}
                  className="cartoon-btn px-3.5 py-1.5 rounded-xl border-2 border-[#FF8FAB] bg-[#FFE3EC] text-xs font-extrabold text-[#9D2B54] cursor-pointer"
                >
                  ยืนยันยกเลิก
                </button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end gap-2">
              <button
                type="button"
                data-ui-sound="cancel"
                onClick={handleCancelClick}
                className="cartoon-btn px-4 py-2 rounded-xl border-2 border-[#E5D4FF] bg-white hover:bg-[#F8EDFF] shadow-[0_3px_0_#D8B4FE] text-xs font-bold text-[#6E5A78] cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                form={formId}
                data-ui-sound={submitSound}
                disabled={submitDisabled}
                className={submitClass}
              >
                {submitLabel}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
