"use client";

import React from "react";
import { useTheme } from "@/lib/theme/theme-provider";

export default function ThemeSwitchButton({
  className = "",
  compact = false,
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
      title={isDark ? "สลับเป็นโหมดพาสเทล (Light)" : "สลับเป็นโหมดมืดหรู (Obsidian Dark)"}
      aria-label={isDark ? "สลับเป็นโหมดพาสเทล" : "สลับเป็นโหมดมืดหรู"}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-all select-none ${
        isDark
          ? "bg-[#1E2023] hover:bg-[#27292E] text-[#E4E4E7] border-white/10"
          : "bg-[#161719] hover:bg-[#222326] text-[#F4F4F5] border-[#3E4145] shadow-[0_2px_0_#111213]"
      } ${className}`}
    >
      {isDark ? (
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" fill="none" stroke="#E4E4E7" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" fill="none" stroke="#D4AF37" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
          <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z" />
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
