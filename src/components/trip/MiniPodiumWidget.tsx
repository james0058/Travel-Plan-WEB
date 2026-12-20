"use client";

import React from "react";
import { User } from "lucide-react";
import type { TripScoreboardEntry } from "@/lib/utils/trip-scoreboard";

interface MiniPodiumWidgetProps {
  entries: TripScoreboardEntry[];
}

export default function MiniPodiumWidget({ entries }: MiniPodiumWidgetProps) {
  const top3 = entries.filter((e) => e.points > 0).slice(0, 3);
  if (top3.length === 0) return null;

  const first = top3[0];
  const second = top3[1];
  const third = top3[2];

  const renderSlot = (
    entry: TripScoreboardEntry | undefined,
    rank: 1 | 2 | 3,
    pillarHeight: string,
    wiggleClass: string
  ) => {
    if (!entry) return null;
    const avatarSize = rank === 1 ? "w-6 h-6" : "w-5 h-5";
    const ringColor =
      rank === 1
        ? "border-[#F4A900]"
        : rank === 2
          ? "border-[#94A3B8]"
          : "border-[#E08E52]";
    const pillarBg =
      rank === 1
        ? "bg-gradient-to-b from-[#FFE680] to-[#F4A900] text-[#7A4E00]"
        : rank === 2
          ? "bg-gradient-to-b from-[#F1F5F9] to-[#94A3B8] text-[#1E293B]"
          : "bg-gradient-to-b from-[#FFD5B5] to-[#E08E52] text-[#7A3E12]";

    return (
      <div
        className={`flex flex-col items-center justify-end ${wiggleClass}`}
        title={`${entry.member.profile.displayName}: ${entry.points} แต้ม`}
      >
        {entry.member.profile.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={entry.member.profile.avatarUrl}
            alt={entry.member.profile.displayName}
            className={`${avatarSize} rounded-full object-cover border-2 ${ringColor} bg-white mb-0.5 shadow-xs`}
          />
        ) : (
          <div
            className={`${avatarSize} rounded-full border-2 ${ringColor} bg-white flex items-center justify-center mb-0.5`}
          >
            <User className="w-3 h-3 text-[#6E5A78]" />
          </div>
        )}
        <div
          className={`w-6 ${pillarHeight} rounded-t-lg ${pillarBg} flex items-center justify-center text-[9px] font-extrabold leading-none shadow-xs`}
        >
          {rank}
        </div>
      </div>
    );
  };

  return (
    <div className="px-2 py-1.5 pb-0 rounded-2xl border-2 border-[#FFD6E8] bg-white/85 shadow-sm flex items-end gap-1 select-none scale-[0.8] origin-top-left sm:scale-100">
      {renderSlot(second, 2, "h-3.5", "animate-mini-wiggle-2")}
      {renderSlot(first, 1, "h-5", "animate-mini-wiggle-1")}
      {renderSlot(third, 3, "h-2.5", "animate-mini-wiggle-3")}
    </div>
  );
}
