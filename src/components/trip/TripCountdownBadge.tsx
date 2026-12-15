"use client";

import React from "react";
import { useTheme } from "@/lib/theme/theme-provider";

export type TripTimelineKind = "upcoming" | "ongoing" | "recent" | "archived";

interface TripCountdownBadgeProps {
  kind: TripTimelineKind;
  label: string;
}

const LIGHT_TAG_STYLE: Record<TripTimelineKind, string> = {
  upcoming: "bg-[#EEF6FF]/95 border-[#7CC6FE] text-[#0369A1]",
  ongoing: "bg-[#E8FBF0]/95 border-[#34D399] text-[#065F46]",
  recent: "bg-[#FFF9DB]/95 border-[#FBBF24] text-[#92400E]",
  archived: "bg-[#F3EAFF]/95 border-[#B185DB] text-[#5B328A]",
};

function LightCountdownIcon({ kind }: { kind: TripTimelineKind }) {
  if (kind === "upcoming") {
    return (
      <svg
        viewBox="0 0 32 32"
        className="w-6 h-6 shrink-0 overflow-visible"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="lc-sky" x1="6" y1="7" x2="26" y2="27" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#BCE0FD" />
            <stop offset="100%" stopColor="#7CC6FE" />
          </linearGradient>
          <linearGradient id="lc-gold" x1="7" y1="4" x2="25" y2="10" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFE082" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        <g className="animate-countdown-wiggle" style={{ transformOrigin: "16px 17px" }}>
          {/* Twin golden alarm bells */}
          <path
            d="M8.5 10.5C6.4 8.8 6.8 6 9 5.3C10.7 4.8 12.1 6 12.3 7.8"
            fill="url(#lc-gold)"
            stroke="#4A3B52"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M23.5 10.5C25.6 8.8 25.2 6 23 5.3C21.3 4.8 19.9 6 19.7 7.8"
            fill="url(#lc-gold)"
            stroke="#4A3B52"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          {/* Little feet */}
          <path d="M10.5 25.5L9 27.5M21.5 25.5L23 27.5" stroke="#4A3B52" strokeWidth="1.8" strokeLinecap="round" />
          {/* Sky-blue glossy body */}
          <circle cx="16" cy="17" r="9.5" fill="url(#lc-sky)" stroke="#4A3B52" strokeWidth="1.7" />
          {/* Cream inner dial */}
          <circle cx="16" cy="17" r="7" fill="#FFFDF9" />
          {/* Glossy highlight */}
          <path d="M11 11.5C12.5 10.2 14.5 9.8 16 10" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" opacity="0.85" />
          {/* Cute face + rosy cheeks */}
          <circle cx="13.3" cy="16.2" r="1.1" fill="#4A3B52" />
          <circle cx="18.7" cy="16.2" r="1.1" fill="#4A3B52" />
          <ellipse cx="11.6" cy="17.8" rx="1.4" ry="0.8" fill="#FF8FAB" opacity="0.75" />
          <ellipse cx="20.4" cy="17.8" rx="1.4" ry="0.8" fill="#FF8FAB" opacity="0.75" />
          <path d="M14.3 18.8C15.1 19.8 16.9 19.8 17.7 18.8" stroke="#4A3B52" strokeWidth="1.4" strokeLinecap="round" />
          {/* Tiny clock hands */}
          <path d="M16 12.2V14.5L17.8 15.4" stroke="#0284C7" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        {/* Twinkling 4-point golden star */}
        <path
          d="M27 4L27.8 6L29.8 6.8L27.8 7.6L27 9.6L26.2 7.6L24.2 6.8L26.2 6Z"
          fill="#FFD166"
          stroke="#F59E0B"
          strokeWidth="0.6"
          className="animate-countdown-twinkle"
          style={{ transformOrigin: "27px 6.8px" }}
        />
      </svg>
    );
  }

  if (kind === "ongoing") {
    return (
      <svg
        viewBox="0 0 32 32"
        className="w-6 h-6 shrink-0 overflow-visible"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="lc-mint" x1="8" y1="6" x2="24" y2="16" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A7F3D0" />
            <stop offset="100%" stopColor="#34D399" />
          </linearGradient>
        </defs>
        <g className="animate-countdown-float">
          {/* Smiling cream cloud */}
          <path
            d="M8.5 25H23.5C25.6 25 27.2 23.4 27.2 21.4C27.2 19.6 25.8 18.1 24 17.9C23.4 15.2 21 13.4 18.2 13.4C16 13.4 14 14.5 13 16.3C12.3 16 11.5 15.8 10.7 15.8C8.2 15.8 6.2 17.8 6.2 20.3C6.2 22.8 6.8 25 8.5 25Z"
            fill="#FFFDF9"
            stroke="#4A3B52"
            strokeWidth="1.6"
          />
          <circle cx="14" cy="20.2" r="0.9" fill="#4A3B52" />
          <circle cx="19" cy="20.2" r="0.9" fill="#4A3B52" />
          <ellipse cx="12.2" cy="21.5" rx="1.2" ry="0.7" fill="#FF8FAB" opacity="0.75" />
          <ellipse cx="20.8" cy="21.5" rx="1.2" ry="0.7" fill="#FF8FAB" opacity="0.75" />
          <path d="M15.4 21.8C16 22.4 17 22.4 17.6 21.8" stroke="#4A3B52" strokeWidth="1.2" strokeLinecap="round" />
          {/* Chubby mint plane */}
          <path
            d="M9.5 12L23 6.5L18.5 14.8L15 12.2L9.5 12Z"
            fill="url(#lc-mint)"
            stroke="#4A3B52"
            strokeWidth="1.5"
            strokeLinejoin="round"
            className="animate-wing-flap"
          />
        </g>
      </svg>
    );
  }

  if (kind === "recent") {
    return (
      <svg
        viewBox="0 0 32 32"
        className="w-6 h-6 shrink-0 overflow-visible"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="lc-butter" x1="6" y1="10" x2="26" y2="25" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF3B0" />
            <stop offset="100%" stopColor="#FCD34D" />
          </linearGradient>
        </defs>
        <g className="animate-countdown-wiggle" style={{ transformOrigin: "16px 17px" }}>
          <path d="M11.5 10.5L13 7.5H19L20.5 10.5" fill="#FDE68A" stroke="#4A3B52" strokeWidth="1.5" strokeLinejoin="round" />
          <rect x="6" y="10.5" width="20" height="14.5" rx="4.5" fill="url(#lc-butter)" stroke="#4A3B52" strokeWidth="1.6" />
          <circle cx="16" cy="17.8" r="4.5" fill="#FFFDF9" stroke="#4A3B52" strokeWidth="1.5" />
          <circle cx="16" cy="17.8" r="2.2" fill="#7CC6FE" />
          <circle cx="15.2" cy="16.9" r="0.8" fill="#FFFFFF" />
          <ellipse cx="9.2" cy="19.5" rx="1.2" ry="0.7" fill="#FF8FAB" opacity="0.8" />
          <ellipse cx="22.8" cy="19.5" rx="1.2" ry="0.7" fill="#FF8FAB" opacity="0.8" />
        </g>
        <path
          d="M25.5 5L26.2 6.8L28 7.5L26.2 8.2L25.5 10L24.8 8.2L23 7.5L24.8 6.8Z"
          fill="#FBBF24"
          className="animate-countdown-twinkle"
          style={{ transformOrigin: "25.5px 7.5px" }}
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 32 32"
      className="w-6 h-6 shrink-0 overflow-visible"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="lc-lav" x1="7" y1="6" x2="25" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EDE2FF" />
          <stop offset="100%" stopColor="#C084FC" />
        </linearGradient>
      </defs>
      <g className="animate-countdown-float">
        <rect x="7.5" y="6" width="17" height="20" rx="3.5" fill="url(#lc-lav)" stroke="#4A3B52" strokeWidth="1.6" />
        <path
          d="M16 11L17.6 14.3L21.2 14.8L18.6 17.3L19.2 20.9L16 19.2L12.8 20.9L13.4 17.3L10.8 14.8L14.4 14.3Z"
          fill="#FFFDF9"
          stroke="#4A3B52"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

function DarkCountdownIcon({ kind }: { kind: TripTimelineKind }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-5 h-5 shrink-0 overflow-visible"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="dc-silver" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="55%" stopColor="#9CA3AF" />
          <stop offset="100%" stopColor="#6B7280" />
        </linearGradient>
        <linearGradient id="dc-gun" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2A2D36" />
          <stop offset="100%" stopColor="#12141A" />
        </linearGradient>
      </defs>

      {kind === "upcoming" && (
        <>
          {/* Chronometer top crown */}
          <path d="M10 2.5h4M12 2.5v2" stroke="url(#dc-silver)" strokeWidth="1.6" strokeLinecap="round" />
          {/* Brushed chrome bezel + gunmetal dial */}
          <circle cx="12" cy="13" r="8.2" fill="url(#dc-gun)" stroke="url(#dc-silver)" strokeWidth="1.5" />
          {/* 4 crisp hour ticks */}
          <path
            d="M12 6.5v1.3M12 18.2v1.3M5.5 13h1.3M17.2 13h1.3"
            stroke="#9CA3AF"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          {/* Static minute hand */}
          <path d="M12 13L15.2 10.5" stroke="#E5E7EB" strokeWidth="1.5" strokeLinecap="round" />
          {/* Sweeping luminous second hand */}
          <g className="animate-chrono-sweep" style={{ transformOrigin: "12px 13px" }}>
            <path d="M12 13V7.6" stroke="#FF4D26" strokeWidth="1.3" strokeLinecap="round" />
          </g>
          <circle cx="12" cy="13" r="1.3" fill="#F8FAFC" />
        </>
      )}

      {kind === "ongoing" && (
        <>
          <circle cx="12" cy="12" r="8.5" fill="url(#dc-gun)" stroke="url(#dc-silver)" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="4.5" stroke="#6B7280" strokeWidth="1" strokeDasharray="2 2" />
          <circle cx="12" cy="12" r="2.2" fill="#34D399" className="animate-pulse" />
        </>
      )}

      {kind === "recent" && (
        <>
          <circle cx="12" cy="12" r="8.5" fill="url(#dc-gun)" stroke="url(#dc-silver)" strokeWidth="1.5" />
          <path d="M8.8 12.2l2.1 2.1 4.4-4.6" stroke="#FBBF24" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}

      {kind === "archived" && (
        <>
          <circle cx="12" cy="12" r="8.5" fill="url(#dc-gun)" stroke="url(#dc-silver)" strokeWidth="1.5" />
          <path
            d="M12 6.8L13.5 10.5L17.2 12L13.5 13.5L12 17.2L10.5 13.5L6.8 12L10.5 10.5Z"
            fill="url(#dc-silver)"
          />
        </>
      )}
    </svg>
  );
}

function LightTrailingAccent() {
  return (
    <svg
      viewBox="0 0 20 20"
      className="w-4 h-4 shrink-0 overflow-visible"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4.5 15.5L7.8 8.2L12.5 12.9L4.5 15.5Z"
        fill="#FFD166"
        stroke="#4A3B52"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path
        d="M14.5 3.5L15.1 5L16.6 5.6L15.1 6.2L14.5 7.7L13.9 6.2L12.4 5.6L13.9 5Z"
        fill="#FF8FAB"
        className="animate-countdown-twinkle"
        style={{ transformOrigin: "14.5px 5.6px" }}
      />
      <circle cx="16.8" cy="10.2" r="1.1" fill="#7CC6FE" />
      <circle cx="10.5" cy="4.2" r="1" fill="#34D399" />
    </svg>
  );
}

function DarkTrailingAccent() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="w-3.5 h-3.5 shrink-0"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8 2L9.3 6.7L14 8L9.3 9.3L8 14L6.7 9.3L2 8L6.7 6.7Z"
        fill="#34D399"
        stroke="#E5E7EB"
        strokeWidth="0.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function TripCountdownBadge({ kind, label }: TripCountdownBadgeProps) {
  const { isDark } = useTheme();

  if (isDark) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[#E5E7EB] cursor-default select-none whitespace-nowrap shrink-0">
        <DarkCountdownIcon kind={kind} />
        <span>{label}</span>
        {kind === "ongoing" && <DarkTrailingAccent />}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xl border border-dashed text-[11px] sm:text-xs font-extrabold cursor-default select-none whitespace-nowrap shrink-0 ${LIGHT_TAG_STYLE[kind]}`}
    >
      <LightCountdownIcon kind={kind} />
      <span>{label}</span>
      {kind === "ongoing" && <LightTrailingAccent />}
    </span>
  );
}
