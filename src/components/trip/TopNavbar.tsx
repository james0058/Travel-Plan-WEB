"use client";

import React from "react";
import Link from "next/link";
import { History, LogIn, LogOut, Plus, RotateCcw, Sparkles } from "lucide-react";
import { CloudMascot, PlaneMascot } from "@/components/cartoon/Mascots";
import { DEMO_USERS } from "@/lib/store/seed-demo";
import { isTripActiveOrRecent } from "@/lib/utils/trip-dates";
import type { Trip, UserProfile } from "@/types/trip";

interface TopNavbarProps {
  authMode: "demo" | "google";
  currentUser: UserProfile;
  trips: Trip[];
  todayUtcMs: number | null;
  activeTripId: string;
  onSelectTrip: (id: string) => void;
  onOpenCreateTrip: () => void;
  onSignOut: () => void;
  onSwitchDemoUser: (key: keyof typeof DEMO_USERS) => void;
  onResetDemo: () => void;
}

export default function TopNavbar({
  authMode,
  currentUser,
  trips,
  todayUtcMs,
  activeTripId,
  onSelectTrip,
  onOpenCreateTrip,
  onSignOut,
  onSwitchDemoUser,
  onResetDemo,
}: TopNavbarProps) {
  return (
    <header className="sticky top-0 z-40 backdrop-blur-md bg-[#FFF9F0]/88 border-b-2 border-[#F5D0E2] shadow-sm">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        {/* Brand Logo with Animated Mascots */}
        <div className="flex items-center gap-2">
          <div className="relative flex items-center">
            <CloudMascot className="w-11 h-8" />
            <PlaneMascot className="w-8 h-8 -ml-3 -mt-3" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-lg sm:text-xl font-extrabold tracking-tight text-[#4A3B52]">
                Puffy<span className="text-[#FF5D8F]">Trip</span>
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FFF3B0] text-[#92400E] border border-[#FFD166]">
                {authMode === "google" ? "Google Account" : "Demo Mode"}
              </span>
            </div>
            <p className="text-[10px] sm:text-[11px] text-[#7A6685] hidden sm:block">
              วางแผนเที่ยวพาสเทล ปักหมุดลงแผนที่กับแก๊งเพื่อน ✨
            </p>
          </div>
        </div>

        {/* Trip Switcher (Active & <= 7 days past) + Create Trip */}
        <div className="flex flex-wrap items-center gap-2">
          {(() => {
            const visibleTrips = trips.filter((t) =>
              isTripActiveOrRecent(t, todayUtcMs)
            );
            return visibleTrips.length > 0 ? (
              <select
                value={
                  visibleTrips.some((t) => t.id === activeTripId)
                    ? activeTripId
                    : visibleTrips[0].id
                }
                onChange={(e) => onSelectTrip(e.target.value)}
                aria-label="เลือกทริปที่กำลังจะไปหรือล่าสุด (ไม่เกิน 7 วัน)"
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
                ยังไม่มีทริปปัจจุบัน
              </span>
            );
          })()}

          <button
            type="button"
            onClick={onOpenCreateTrip}
            className="cartoon-btn px-3 sm:px-4 py-1.5 rounded-full bg-[#FFD166] text-[#6B4400] text-xs sm:text-sm font-bold border-2 border-[#F59E0B] shadow-[0_3px_0_#F59E0B] flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>สร้างแพลน</span>
          </button>
        </div>

        {/* Profile & Trip History + Google Auth / Demo Switcher */}
        <div className="flex items-center gap-2">
          <Link
            href="/profile"
            className="cartoon-btn px-3 py-1.5 rounded-full bg-[#EDE2FF] text-[#5B328A] border-2 border-[#B185DB] shadow-[0_3px_0_#B185DB] text-xs font-bold flex items-center gap-1.5"
          >
            <History className="w-3.5 h-3.5" />
            <span>Profile</span>
          </Link>
          {authMode === "demo" ? (
            <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-full border-2 border-[#EDE2FF]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.displayName}
                className="w-6 h-6 rounded-full border border-[#FFD6E8]"
              />
              <select
                aria-label="สลับผู้ใช้ทดสอบ (Demo)"
                value={
                  Object.entries(DEMO_USERS).find(
                    ([, u]) => u.id === currentUser.id
                  )?.[0] || "ploy"
                }
                onChange={(e) =>
                  onSwitchDemoUser(e.target.value as keyof typeof DEMO_USERS)
                }
                className="text-xs font-bold text-[#4A3B52] bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="ploy">พลอย (Owner)</option>
                <option value="mikk">มิกซ์ (Member)</option>
                <option value="fern">เฟิร์น (Member)</option>
                <option value="pao">เปา (Guest / Request)</option>
              </select>
              <button
                type="button"
                onClick={onResetDemo}
                title="รีเซ็ตข้อมูลตัวอย่าง"
                className="p-1 text-[#8C7A96] hover:text-[#FF5D8F] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-full border-2 border-[#FFD6E8]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={currentUser.avatarUrl}
                  alt={currentUser.displayName}
                  className="w-6 h-6 rounded-full"
                />
                <span className="text-xs font-bold hidden sm:inline">
                  {currentUser.displayName}
                </span>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="p-2 rounded-full bg-[#FFE3EC] text-[#9D2B54] cursor-pointer"
                title="ออกจากระบบ"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}

          {authMode === "google" ? null : (
            <Link
              href="/login"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border-2 border-[#D6EEFF] text-xs font-bold text-[#075985] hover:bg-[#EEF7FF]"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>เข้าสู่ระบบ</span>
              <Sparkles className="w-3 h-3 text-[#FFD166]" />
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
