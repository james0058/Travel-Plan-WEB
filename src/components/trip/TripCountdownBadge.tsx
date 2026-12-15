"use client";

import React from "react";
import { useTheme } from "@/lib/theme/theme-provider";

export type TripTimelineKind = "upcoming" | "ongoing" | "recent" | "archived";

interface TripCountdownBadgeProps {
  kind: TripTimelineKind;
  label: string;
}

const DARK_DOT_CLASS: Record<TripTimelineKind, string> = {
  upcoming: "bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.75)]",
  ongoing: "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]",
  recent: "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]",
  archived: "bg-zinc-500",
};

const LIGHT_TAG_STYLE: Record<TripTimelineKind, string> = {
  upcoming: "bg-[#EEF6FF]/95 border-[#7CC6FE] text-[#0369A1]",
  ongoing: "bg-[#E8FBF0]/95 border-[#34D399] text-[#065F46]",
  recent: "bg-[#FFF9DB]/95 border-[#FBBF24] text-[#92400E]",
  archived: "bg-[#F3EAFF]/95 border-[#B185DB] text-[#5B328A]",
};

function CountdownCartoonIcon({ kind }: { kind: TripTimelineKind }) {
  if (kind === "upcoming") {
    return (
      <svg
        viewBox="0 0 28 28"
        className="w-5 h-5 shrink-0 overflow-visible"
        fill="none"
        aria-hidden="true"
      >
        <g className="animate-countdown-wiggle" style={{ transformOrigin: "14px 15px" }}>
          {/* Twin alarm bells */}
          <path
            d="M7 8.5C5.2 7 5.5 4.8 7.5 4.2C8.9 3.8 10 4.8 10.2 6.2"
            fill="#FFD166"
            stroke="#0284C7"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M21 8.5C22.8 7 22.5 4.8 20.5 4.2C19.1 3.8 18 4.8 17.8 6.2"
            fill="#FFD166"
            stroke="#0284C7"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          {/* Clock body */}
          <circle
            cx="14"
            cy="15"
            r="8.5"
            fill="#FFFFFF"
            stroke="#38BDF8"
            strokeWidth="2"
          />
          {/* Cute inner face */}
          <circle cx="11.5" cy="14" r="1" fill="#0369A1" />
          <circle cx="16.5" cy="14" r="1" fill="#0369A1" />
          <path
            d="M12.3 16.7C13 17.6 15 17.6 15.7 16.7"
            stroke="#FF8FAB"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          {/* Clock hands */}
          <path
            d="M14 10.5V14.5L16.5 15.8"
            stroke="#0284C7"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
        {/* Twinkling mini star */}
        <path
          d="M23.5 3.5L24.2 5L25.7 5.7L24.2 6.4L23.5 7.9L22.8 6.4L21.3 5.7L22.8 5Z"
          fill="#FFD166"
          className="animate-countdown-twinkle"
          style={{ transformOrigin: "23.5px 5.7px" }}
        />
      </svg>
    );
  }

  if (kind === "ongoing") {
    return (
      <svg
        viewBox="0 0 28 28"
        className="w-5 h-5 shrink-0 overflow-visible"
        fill="none"
        aria-hidden="true"
      >
        <g className="animate-countdown-float">
          {/* Fluffy pastel cloud */}
          <path
            d="M7 21.5H20.5C22.4 21.5 23.8 20.1 23.8 18.4C23.8 16.8 22.6 15.6 21 15.4C20.5 13 18.4 11.4 16 11.4C14.1 11.4 12.4 12.4 11.5 14C10.9 13.7 10.2 13.5 9.5 13.5C7.3 13.5 5.5 15.3 5.5 17.5C5.5 19.7 5.8 21.5 7 21.5Z"
            fill="#FFFFFF"
            stroke="#34D399"
            strokeWidth="1.6"
          />
          {/* Tiny plane */}
          <path
            d="M8.5 11.5L19.5 6.5L16 13.5L13.5 11.5L8.5 11.5Z"
            fill="#6EE7B7"
            stroke="#059669"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </g>
      </svg>
    );
  }

  if (kind === "recent") {
    return (
      <svg
        viewBox="0 0 28 28"
        className="w-5 h-5 shrink-0 overflow-visible"
        fill="none"
        aria-hidden="true"
      >
        <g className="animate-countdown-wiggle" style={{ transformOrigin: "14px 15px" }}>
          <rect
            x="5"
            y="9"
            width="18"
            height="13"
            rx="4"
            fill="#FFFFFF"
            stroke="#F59E0B"
            strokeWidth="1.8"
          />
          <path
            d="M10 9L11.5 6.5H16.5L18 9"
            fill="#FDE68A"
            stroke="#F59E0B"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="14" cy="15.5" r="3.8" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.5" />
          <circle cx="14" cy="15.5" r="1.4" fill="#D97706" />
        </g>
        <circle
          cx="22"
          cy="6"
          r="1.8"
          fill="#FBBF24"
          className="animate-countdown-twinkle"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 28 28"
      className="w-5 h-5 shrink-0 overflow-visible"
      fill="none"
      aria-hidden="true"
    >
      <g className="animate-countdown-float">
        <path
          d="M14 4.5L16.7 10.2L23 11.1L18.4 15.5L19.5 21.8L14 18.8L8.5 21.8L9.6 15.5L5 11.1L11.3 10.2L14 4.5Z"
          fill="#FFFFFF"
          stroke="#A855F7"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <circle cx="14" cy="14" r="2" fill="#C084FC" />
      </g>
    </svg>
  );
}

export default function TripCountdownBadge({ kind, label }: TripCountdownBadgeProps) {
  const { isDark } = useTheme();

  if (isDark) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[#D1D5DB] cursor-default select-none whitespace-nowrap shrink-0">
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${
            kind !== "archived" ? "animate-pulse" : ""
          } ${DARK_DOT_CLASS[kind]}`}
        />
        <span>{label}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xl border border-dashed text-[11px] sm:text-xs font-extrabold cursor-default select-none whitespace-nowrap shrink-0 ${LIGHT_TAG_STYLE[kind]}`}
    >
      <CountdownCartoonIcon kind={kind} />
      <span>{label}</span>
    </span>
  );
}
