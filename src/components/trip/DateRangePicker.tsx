"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";

interface DateRangePickerProps {
  startDate: string;
  endDate: string;
  onChange: (startDate: string, endDate: string) => void;
  disabled?: boolean;
  placeholder?: string;
}

const TH_MONTHS = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];

const TH_MONTHS_SHORT = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];

const WEEKDAYS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function parseIsoParts(iso: string): { year: number; month: number; day: number } | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function formatThaiShort(iso: string): string {
  const parts = parseIsoParts(iso);
  if (!parts) return iso;
  return `${parts.day} ${TH_MONTHS_SHORT[parts.month]} ${parts.year + 543}`;
}

function countInclusiveDays(startIso: string, endIso: string): number | null {
  const s = parseIsoParts(startIso);
  const e = parseIsoParts(endIso);
  if (!s || !e) return null;
  const sMs = Date.UTC(s.year, s.month, s.day);
  const eMs = Date.UTC(e.year, e.month, e.day);
  return Math.max(1, Math.round((eMs - sMs) / 86_400_000) + 1);
}

export default function DateRangePicker({
  startDate,
  endDate,
  onChange,
  disabled = false,
  placeholder = "กดเพื่อเลือกวันเริ่ม - วันสิ้นสุด",
}: DateRangePickerProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [todayIso, setTodayIso] = useState("");
  const [viewYear, setViewYear] = useState(2026);
  const [viewMonth, setViewMonth] = useState(11);
  const [draftStart, setDraftStart] = useState<string | null>(null);
  const [hoverIso, setHoverIso] = useState<string | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const now = new Date();
      const iso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
      setTodayIso(iso);
      setViewYear(now.getFullYear());
      setViewMonth(now.getMonth());
    });
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setDraftStart(null);
        setHoverIso(null);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  const jumpToTodayMonth = () => {
    const now = new Date();
    setTodayIso(toIsoDate(now.getFullYear(), now.getMonth(), now.getDate()));
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
  };

  const handleToggleOpen = () => {
    if (disabled) return;
    if (!open) {
      const now = new Date();
      setTodayIso(toIsoDate(now.getFullYear(), now.getMonth(), now.getDate()));
      // Always start on current month & year when no dates chosen yet, or jump to startDate's month when editing
      const parsedStart = startDate ? parseIsoParts(startDate) : null;
      if (parsedStart) {
        setViewYear(parsedStart.year);
        setViewMonth(parsedStart.month);
      } else {
        setViewYear(now.getFullYear());
        setViewMonth(now.getMonth());
      }
      setDraftStart(null);
      setHoverIso(null);
    }
    setOpen((prev) => !prev);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const cells: Array<{ day: number; iso: string } | null> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, iso: toIsoDate(viewYear, viewMonth, d) });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const activeRangeStart = useMemo(() => {
    if (draftStart) {
      if (hoverIso && hoverIso < draftStart) return hoverIso;
      return draftStart;
    }
    return startDate || null;
  }, [draftStart, hoverIso, startDate]);

  const activeRangeEnd = useMemo(() => {
    if (draftStart) {
      if (hoverIso && hoverIso < draftStart) return draftStart;
      return hoverIso || draftStart;
    }
    return endDate || null;
  }, [draftStart, hoverIso, endDate]);

  const handleSelectDay = (clickedIso: string) => {
    if (!draftStart) {
      setDraftStart(clickedIso);
      setHoverIso(clickedIso);
      return;
    }
    if (clickedIso >= draftStart) {
      onChange(draftStart, clickedIso);
    } else {
      onChange(clickedIso, draftStart);
    }
    setDraftStart(null);
    setHoverIso(null);
    setOpen(false);
  };

  const dayCount =
    startDate && endDate ? countInclusiveDays(startDate, endDate) : null;

  return (
    <div ref={rootRef} className="relative">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={handleToggleOpen}
          className={`w-full px-3.5 py-2.5 rounded-xl border-2 text-left flex items-center justify-between gap-2 transition ${
            disabled
              ? "bg-[#F8F3FA] border-[#E8DCEB] text-[#9A85A8] cursor-not-allowed"
              : open
              ? "bg-white border-[#FF8FAB] shadow-[0_3px_0_#FFD6E8] cursor-pointer"
              : "bg-white border-[#F0D9E8] hover:border-[#FF8FAB] cursor-pointer"
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Calendar className="w-4 h-4 text-[#FF5D8F] shrink-0" />
            {draftStart ? (
              <span className="text-xs sm:text-sm font-bold text-[#0284C7] truncate">
                {formatThaiShort(draftStart)} → เลือกวันสิ้นสุด...
              </span>
            ) : startDate && endDate ? (
              <span className="text-xs sm:text-sm font-bold text-[#4A3B52] truncate">
                {formatThaiShort(startDate)} → {formatThaiShort(endDate)}
              </span>
            ) : (
              <span className="text-xs sm:text-sm text-[#9A85A8] truncate">
                {placeholder}
              </span>
            )}
          </span>

          {dayCount && !draftStart && (
            <span className="px-2 py-0.5 rounded-full bg-[#FFE3EC] text-[#9D2B54] text-[11px] font-extrabold shrink-0">
              {dayCount} วัน
            </span>
          )}
        </button>

        {!disabled && (startDate || endDate) && (
          <button
            type="button"
            onClick={() => {
              onChange("", "");
              setDraftStart(null);
              setHoverIso(null);
            }}
            title="ล้างวันที่"
            className="p-2.5 rounded-xl bg-[#FFE3EC] text-[#9D2B54] hover:bg-[#FFD6E8] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {open && (
        <div className="mt-2 w-full rounded-2xl bg-[#FFFDF9] border-2 border-[#FFD6E8] shadow-[0_8px_24px_rgba(255,143,171,0.22)] p-3.5 space-y-3 z-30">
          {/* Instruction & Quick Today Jump */}
          <div className="flex items-center justify-between gap-2">
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
                draftStart
                  ? "bg-[#D6EEFF] text-[#075985]"
                  : "bg-[#FFE3EC] text-[#9D2B54]"
              }`}
            >
              {draftStart
                ? "ครั้งที่ 2: กดเลือกวันสิ้นสุด"
                : "ครั้งที่ 1: กดเลือกวันเริ่มทริป"}
            </span>

            <button
              type="button"
              onClick={jumpToTodayMonth}
              className="px-2.5 py-1 rounded-full bg-[#FFF3B0] text-[#7A5400] border border-[#FFD166] text-[11px] font-bold cursor-pointer"
            >
              เดือนปัจจุบัน
            </button>
          </div>

          {/* Month Header */}
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 rounded-full bg-[#FFF0F6] text-[#9D2B54] hover:bg-[#FFD6E8] cursor-pointer"
              aria-label="เดือนก่อนหน้า"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-extrabold text-[#4A3B52]">
              {TH_MONTHS[viewMonth]} {viewYear + 543}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1.5 rounded-full bg-[#FFF0F6] text-[#9D2B54] hover:bg-[#FFD6E8] cursor-pointer"
              aria-label="เดือนถัดไป"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((w) => (
              <span
                key={w}
                className="text-[11px] font-bold text-[#9A85A8] py-1"
              >
                {w}
              </span>
            ))}

            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <span key={`empty-${idx}`} className="h-8" />;
              }
              const isToday = cell.iso === todayIso;
              const isStart = activeRangeStart === cell.iso;
              const isEnd = activeRangeEnd === cell.iso;
              const isEndpoint = isStart || isEnd;
              const isInRange =
                Boolean(activeRangeStart && activeRangeEnd) &&
                cell.iso > activeRangeStart! &&
                cell.iso < activeRangeEnd!;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => handleSelectDay(cell.iso)}
                  onMouseEnter={() => {
                    if (draftStart) setHoverIso(cell.iso);
                  }}
                  className={`relative h-8 rounded-xl text-xs font-bold transition flex items-center justify-center cursor-pointer ${
                    isEndpoint
                      ? "bg-[#FF5D8F] text-white font-extrabold shadow-[0_2px_0_#D6336C]"
                      : isInRange
                      ? "bg-[#FFE3EC] text-[#9D2B54]"
                      : "hover:bg-[#D6EEFF]/60 text-[#4A3B52]"
                  } ${isToday && !isEndpoint ? "ring-2 ring-[#FFD166] bg-[#FFF9DB]" : ""}`}
                >
                  <span>{cell.day}</span>
                  {isToday && (
                    <span
                      className={`absolute bottom-0.5 w-1 h-1 rounded-full ${
                        isEndpoint ? "bg-white" : "bg-[#F59E0B]"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
