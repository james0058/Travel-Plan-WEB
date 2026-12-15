"use client";

import React, { useState } from "react";
import DateRangePicker from "@/components/trip/DateRangePicker";
import FormModalShell from "@/components/ui/FormModalShell";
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

  const isDirty = startDate !== trip.startDate || endDate !== trip.endDate;

  return (
    <FormModalShell
      title="แก้ไขช่วงเวลาทริป"
      icon={<span className="text-2xl">📅</span>}
      formId="edit-trip-dates-form"
      isDirty={isDirty}
      onClose={onClose}
      submitLabel="บันทึกช่วงเวลา"
      maxWidthClass="max-w-md"
    >
      <form id="edit-trip-dates-form" onSubmit={handleSubmit} className="space-y-4">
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

      </form>
    </FormModalShell>
  );
}
