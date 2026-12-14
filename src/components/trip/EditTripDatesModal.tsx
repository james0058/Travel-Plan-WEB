"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import DateRangePicker from "@/components/trip/DateRangePicker";
import type { Trip } from "@/types/trip";

interface EditTripDatesModalProps {
  trip: Trip;
  onClose: () => void;
  onSave: (startDate: string, endDate: string) => void;
}

export default function EditTripDatesModal({
  trip,
  onClose,
  onSave,
}: EditTripDatesModalProps) {
  const [startDate, setStartDate] = useState(trip.startDate);
  const [endDate, setEndDate] = useState(trip.endDate);
  const [error, setError] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDate || !endDate) {
      setError(true);
      return;
    }
    onSave(startDate, endDate);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#4A3B52]/50 p-4 overscroll-contain">
      <div className="cartoon-card w-full max-w-md bg-[#FFFDF9] p-5 sm:p-6 animate-pop-in">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="text-2xl">📅</span>
            <h2 className="text-lg font-bold text-[#4A3B52]">แก้ไขช่วงเวลาทริป</h2>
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
          <div>
            <p className="text-xs font-bold text-[#5C4B66] mb-1.5 truncate">
              {trip.title}
            </p>
            <DateRangePicker
              startDate={startDate}
              endDate={endDate}
              onChange={(s, e) => {
                setStartDate(s);
                setEndDate(e);
                if (s && e) setError(false);
              }}
            />
            {error && (
              <p className="text-[11px] font-bold text-[#D6336C] mt-1">
                กรุณากดเลือกวันเริ่มและวันสิ้นสุด
              </p>
            )}
          </div>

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
              บันทึกช่วงเวลา
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
