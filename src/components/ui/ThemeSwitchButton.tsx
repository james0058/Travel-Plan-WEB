"use client";

import React from "react";
import { useTheme } from "@/lib/theme/theme-provider";
import { playThemeSwitchSound } from "@/lib/utils/map-sound";

export default function ThemeSwitchButton({
  className = "",
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const { isDark, toggleTheme } = useTheme();

  const handleToggle = () => {
    playThemeSwitchSound(!isDark);
    toggleTheme();
  };

  return (
    <button
      type="button"
      data-ui-sound="none"
      onClick={handleToggle}
      title={isDark ? "สลับเป็นโหมดพาสเทล (Light)" : "สลับเป็นโหมดมืดหรู (Obsidian Dark)"}
      aria-label={isDark ? "สลับเป็นโหมดพาสเทล" : "สลับเป็นโหมดมืดหรู"}
      className={`cartoon-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold border-2 cursor-pointer transition-all select-none ${
        isDark
          ? "bg-[#1A1B1D] text-[#D4AF37] border-[#D4AF37]/70 hover:border-[#D4AF37] shadow-[0_2px_0_#000000]"
          : "bg-[#111213] text-[#E5C76B] border-[#3E4145] hover:border-[#D4AF37] shadow-[0_2px_0_#222326]"
      } ${className}`}
    >
      {isDark ? (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="5" fill="#FFD166" stroke="#D4AF37" strokeWidth="1.5" />
          <path
            d="M12 2v2.5M12 19.5V22M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2 12h2.5M19.5 12H22M4.93 19.07l1.77-1.77M17.3 6.7l1.77-1.77"
            stroke="#E5C76B"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z"
            fill="#D4AF37"
            stroke="#E5C76B"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M17.5 4.5 18.4 6.6 20.5 7.5 18.4 8.4 17.5 10.5 16.6 8.4 14.5 7.5 16.6 6.6Z" fill="#7A0C18" stroke="#D4AF37" strokeWidth="0.9" />
        </svg>
      )}
      {!compact && (
        <span className="hidden sm:inline whitespace-nowrap">
          {isDark ? "โหมดพาสเทล" : "โหมดมืด"}
        </span>
      )}
    </button>
  );
}
