"use client";

import React from "react";
import { useTheme } from "@/lib/theme/theme-provider";

export default function ThemeSwitchButton({
  className = "",
}: {
  className?: string;
  compact?: boolean;
}) {
  const { isDark, toggleTheme } = useTheme();

  const handleToggle = () => {
    import("@/lib/utils/map-sound").then((m) => m.playThemeSwitchSound(!isDark));
    toggleTheme();
  };

  return (
    <button
      type="button"
      data-ui-sound="none"
      onClick={handleToggle}
      title={isDark ? "สลับเป็นโหมดพาสเทล (LIGHT MODE)" : "สลับเป็นโหมดมืด (DARK MODE)"}
      aria-label={isDark ? "สลับเป็นโหมดพาสเทล" : "สลับเป็นโหมดมืด"}
      className={`theme-switch-pill relative w-[68px] h-[28px] sm:w-[96px] sm:h-[38px] rounded-full p-1 inline-flex items-center cursor-pointer transition-all duration-300 select-none shrink-0 ${
        isDark
          ? "bg-gradient-to-b from-[#0E1116] via-[#1C222B] to-[#29313D] border border-[#101318] shadow-[inset_0_3px_7px_rgba(0,0,0,0.85),0_1px_0_rgba(255,255,255,0.14)]"
          : "bg-gradient-to-b from-[#DFE4EC] via-[#EEF1F6] to-[#F7F9FC] border border-[#D5DCE6] shadow-[inset_0_2px_5px_rgba(15,23,42,0.22),0_1px_0_#FFFFFF]"
      } ${className}`}
    >
      {/* Track Labels */}
      <span
        className={`absolute left-2 sm:left-3 text-[6.5px] sm:text-[8.5px] leading-[1.05] font-extrabold tracking-wider text-left transition-opacity duration-200 ${
          isDark ? "opacity-0" : "opacity-100 text-[#64748B]"
        }`}
      >
        LIGHT
        <br />
        MODE
      </span>

      <span
        className={`absolute right-2 sm:right-3 text-[6.5px] sm:text-[8.5px] leading-[1.05] font-extrabold tracking-wider text-right transition-opacity duration-200 ${
          isDark ? "opacity-100 text-[#9CA3AF]" : "opacity-0"
        }`}
      >
        DARK
        <br />
        MODE
      </span>

      {/* Raised 3D Pearl-White Circular Knob */}
      <span
        className={`theme-switch-knob relative z-10 w-[20px] h-[20px] sm:w-[30px] sm:h-[30px] rounded-full bg-gradient-to-b from-[#FFFFFF] via-[#F4F6FA] to-[#E2E8F0] border border-white/90 shadow-[0_2px_6px_rgba(0,0,0,0.35),inset_0_1px_1px_#FFFFFF] flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.34,1.25,0.64,1)] ${
          isDark ? "translate-x-0" : "translate-x-[38px] sm:translate-x-[56px]"
        }`}
      >
        {isDark ? (
          <svg viewBox="0 0 24 24" className="w-3 h-3 sm:w-4 sm:h-4" fill="none" stroke="#94A3B8" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
            <path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z" />
            <path d="M16.5 4.5v2M15.5 5.5h2M19.5 8v1.6M18.7 8.8h1.6" strokeLinecap="round" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="w-3 h-3 sm:w-4 sm:h-4" fill="none" stroke="#94A3B8" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2.5v2M12 19.5v2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M2.5 12h2M19.5 12h2M5.2 18.8l1.4-1.4M17.4 6.6l1.4-1.4" />
          </svg>
        )}
      </span>
    </button>
  );
}
