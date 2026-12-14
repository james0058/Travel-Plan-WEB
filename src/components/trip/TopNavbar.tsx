"use client";

import React from "react";
import Link from "next/link";
import { History, LogOut, Plus, ShieldCheck } from "lucide-react";
import { CloudMascot, PlaneMascot } from "@/components/cartoon/Mascots";
import { isTripActiveOrRecent } from "@/lib/utils/trip-dates";
import type { Trip, UserProfile } from "@/types/trip";

interface TopNavbarProps {
  currentUser: UserProfile;
  isAdmin?: boolean;
  trips: Trip[];
  todayUtcMs: number | null;
  activeTripId: string;
  onSelectTrip: (id: string) => void;
  onOpenCreateTrip: () => void;
  onSignOut: () => void;
}

export default function TopNavbar({
  currentUser,
  isAdmin = false,
  trips,
  todayUtcMs,
  activeTripId,
  onSelectTrip,
  onOpenCreateTrip,
  onSignOut,
}: TopNavbarProps) {
  const visibleTrips = trips.filter((t) => isTripActiveOrRecent(t, todayUtcMs));

  return (
    <header className="sticky top-0 z-40 backdrop-blur-md bg-[#FFF9F0]/88 border-b-2 border-[#F5D0E2] shadow-sm">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        {/* Brand Logo with Animated Mascots */}
        <Link href="/" className="flex items-center gap-2">
          <div className="relative flex items-center">
            <CloudMascot className="w-11 h-8" />
            <PlaneMascot className="w-8 h-8 -ml-3 -mt-3" />
          </div>
          <span className="text-lg sm:text-xl font-extrabold tracking-tight text-[#4A3B52]">
            Puffy<span className="text-[#FF5D8F]">Trip</span>
          </span>
        </Link>

        {/* Trip Switcher (Active & <= 7 days past) + Create Trip */}
        <div className="flex flex-wrap items-center gap-2">
          {visibleTrips.length > 0 ? (
            <select
              value={
                visibleTrips.some((t) => t.id === activeTripId)
                  ? activeTripId
                  : visibleTrips[0].id
              }
              onChange={(e) => onSelectTrip(e.target.value)}
              aria-label="เลือกทริป"
              className="px-3 py-1.5 rounded-full border-2 border-[#BCE0FD] bg-white text-xs sm:text-sm font-bold text-[#4A3B52] max-w-[200px] sm:max-w-[270px] truncate cursor-pointer"
            >
              {visibleTrips.map((t) => (
                <option key={t.id} value={t.id}>
                  ✈️ {t.title}
                </option>
              ))}
            </select>
          ) : (
            <span className="px-3 py-1.5 rounded-full border-2 border-[#EDE2FF] bg-white text-xs font-bold text-[#7A6685]">
              ยังไม่มีทริป
            </span>
          )}

          <button
            type="button"
            onClick={onOpenCreateTrip}
            className="cartoon-btn px-3 sm:px-4 py-1.5 rounded-full bg-[#FFD166] text-[#6B4400] text-xs sm:text-sm font-bold border-2 border-[#F59E0B] shadow-[0_3px_0_#F59E0B] flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>สร้างแพลน</span>
          </button>
        </div>

        {/* Profile, Admin & Logout */}
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Link
              href="/admin"
              className="cartoon-btn px-3 py-1.5 rounded-full bg-[#FFF3B0] text-[#7A5400] border-2 border-[#FFD166] shadow-[0_3px_0_#FFD166] text-xs font-bold flex items-center gap-1.5"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin</span>
            </Link>
          )}

          <Link
            href="/profile"
            className="cartoon-btn px-3 py-1.5 rounded-full bg-[#EDE2FF] text-[#5B328A] border-2 border-[#B185DB] shadow-[0_3px_0_#B185DB] text-xs font-bold flex items-center gap-1.5"
          >
            <History className="w-3.5 h-3.5" />
            <span>Profile</span>
          </Link>

          <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-full border-2 border-[#FFD6E8]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={currentUser.avatarUrl}
              alt={currentUser.displayName}
              className="w-6 h-6 rounded-full"
            />
            <span className="text-xs font-bold hidden sm:inline max-w-[140px] truncate">
              {currentUser.displayName}
            </span>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="p-2 rounded-full bg-[#FFE3EC] text-[#9D2B54] cursor-pointer hover:bg-[#FFD6E8]"
            title="ออกจากระบบ"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
