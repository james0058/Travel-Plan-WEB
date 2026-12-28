"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Clock } from "lucide-react";
import { CloudMascot, PlaneMascot } from "@/components/cartoon/Mascots";
import { NotificationBell } from "@/components/trip/NotificationCenter";
import ThemedIcon from "@/components/ui/ThemedIcon";
import ThemeSwitchButton from "@/components/ui/ThemeSwitchButton";
import { useTheme } from "@/lib/theme/theme-provider";
import type { TripNotificationItem } from "@/lib/hooks/useTripNotifications";
import {
  getTripTimelineStatus,
  isTripActiveOrRecent,
} from "@/lib/utils/trip-dates";
import type { Trip, UserProfile } from "@/types/trip";

export interface TopNavbarNotificationsProps {
  notifications: TripNotificationItem[];
  unreadCount: number;
  browserSupported: boolean;
  needsIosHomeScreenInstall?: boolean;
  browserPermission: NotificationPermission;
  browserAlertsEnabled: boolean;
  onToggleBrowserAlerts: () => void;
  onMarkAllRead: () => void;
  onSelectNotification: (item: TripNotificationItem) => void;
}

interface TopNavbarProps {
  currentUser: UserProfile;
  isAdmin?: boolean;
  trips: Trip[];
  todayUtcMs: number | null;
  activeTripId: string;
  onSelectTrip: (id: string) => void;
  onOpenCreateTrip: () => void;
  notificationProps?: TopNavbarNotificationsProps;
}

export default function TopNavbar({
  currentUser,
  isAdmin = false,
  trips,
  todayUtcMs,
  activeTripId,
  onSelectTrip,
  onOpenCreateTrip,
  notificationProps,
}: TopNavbarProps) {
  const visibleTrips = trips.filter((t) => isTripActiveOrRecent(t, todayUtcMs));
  const selectedTrip =
    visibleTrips.find((t) => t.id === activeTripId) || visibleTrips[0] || null;
  const { isDark } = useTheme();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!dropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [dropdownOpen]);

  const getCountdownStyle = (
    kind: ReturnType<typeof getTripTimelineStatus>["kind"]
  ) => {
    if (kind === "upcoming") return "bg-[#FFE3EC] text-[#9D2B54] border-[#FF8FAB]";
    if (kind === "ongoing")
      return isDark
        ? "bg-[#D8F8E8] text-[#0B0D12] border-[#6EE7B7]"
        : "bg-[#D8F8E8] text-[#166534] border-[#6EE7B7]";
    if (kind === "recent") return "bg-[#FFF3B0] text-[#7A5400] border-[#FFD166]";
    return "bg-[#EDE2FF] text-[#5B328A] border-[#B185DB]";
  };

  const selectedStatus = selectedTrip
    ? getTripTimelineStatus(selectedTrip, todayUtcMs)
    : null;

  return (
    <header
      className={
        isDark
          ? "sticky top-0 z-40 bg-[#0E1015]/92 backdrop-blur-xl border-b border-white/[0.08]"
          : "sticky top-0 z-40 bg-[#FFF9F0]/96 border-b-2 border-[#F5D0E2] shadow-sm"
      }
    >
      <div className="max-w-[1440px] mx-auto px-2.5 sm:px-6 py-2 sm:py-2.5 flex flex-wrap items-center justify-between gap-x-1.5 sm:gap-x-2 gap-y-2">
        {/* Brand Logo */}
        <Link href="/" className="order-1 flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="relative flex items-center">
            <PlaneMascot className={isDark ? "w-6 h-6 sm:w-7 sm:h-7" : "w-7 h-7 sm:w-10 sm:h-10"} />
            {!isDark && <CloudMascot className="hidden sm:block w-7 h-5 -ml-2.5 mt-4 opacity-90" />}
          </div>
          {isDark ? (
            <span className="text-[11px] sm:text-sm font-bold tracking-[0.14em] sm:tracking-[0.18em] uppercase text-white">
              PUFFYTRIP
            </span>
          ) : (
            <span className="text-sm sm:text-xl font-extrabold tracking-tight text-[#4A3B52]">
              Puffy<span className="text-[#FF5D8F]">Trip</span>
            </span>
          )}
        </Link>

        {/* Trip Switcher + Create Trip */}
        <div
          className={`order-3 lg:order-2 w-full lg:w-auto flex items-center gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 ${
            isDark ? "border-white/[0.08]" : "border-[#F5D0E2]/70"
          }`}
        >
          {selectedTrip ? (
            <div ref={dropdownRef} className="relative flex-1 lg:flex-none min-w-0">
              <button
                type="button"
                onClick={() => setDropdownOpen((v) => !v)}
                aria-expanded={dropdownOpen}
                aria-label="เลือกทริป"
                className="cartoon-btn w-full lg:w-auto px-3 py-1.5 rounded-full border-2 border-[#BCE0FD] bg-white hover:bg-[#FFF5FA] shadow-[0_3px_0_#D6EEFF] text-xs sm:text-sm font-bold text-[#4A3B52] flex items-center justify-between lg:justify-start gap-2 cursor-pointer lg:max-w-[340px]"
              >
                {selectedTrip.coverGifUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selectedTrip.coverGifUrl}
                    alt={selectedTrip.title}
                    className="w-5 h-5 rounded-full object-cover border border-[#FFD6E8] shrink-0"
                  />
                ) : (
                  <PlaneMascot className="w-5 h-5 shrink-0" />
                )}
                <span className="truncate">{selectedTrip.title}</span>
                {selectedStatus && (
                  <span
                    className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold border shrink-0 ${getCountdownStyle(
                      selectedStatus.kind
                    )}`}
                  >
                    <Clock className="w-3 h-3" />
                    {selectedStatus.label}
                  </span>
                )}
                <ChevronDown
                  className={`w-4 h-4 text-[#7D6B88] shrink-0 transition-transform duration-150 ${
                    dropdownOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {dropdownOpen && (
                <div className="absolute left-0 mt-2 w-72 sm:w-80 rounded-2xl bg-[#FFFDF9] border-2 border-[#FFD6E8] shadow-[0_6px_0_#F2DCE9] p-2 space-y-1.5 z-50 animate-pop-in">
                  {visibleTrips.map((t) => {
                    const isActive = t.id === selectedTrip.id;
                    const st = getTripTimelineStatus(t, todayUtcMs);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        data-ui-sound="dropdown-item"
                        onClick={() => {
                          onSelectTrip(t.id);
                          setDropdownOpen(false);
                        }}
                        className={`w-full p-2.5 rounded-xl border-2 text-left flex items-center justify-between gap-2 cursor-pointer ${
                          isActive
                            ? "bg-[#FFF0F6] border-[#FF8FAB]"
                            : "bg-white border-transparent hover:bg-[#FFF9F0] hover:border-[#F0D9E8]"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {t.coverGifUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={t.coverGifUrl}
                              alt={t.title}
                              className="w-8 h-8 rounded-xl object-cover border border-[#FFD6E8] shrink-0 bg-[#FFF3B0]"
                            />
                          ) : (
                            <span className="w-8 h-8 rounded-xl bg-[#D6EEFF] flex items-center justify-center shrink-0">
                              <PlaneMascot className="w-6 h-6" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-extrabold text-[#4A3B52] truncate">
                              {t.title}
                            </p>
                            <p className="text-[11px] text-[#7D6B88]">
                              {t.startDate} → {t.endDate}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${getCountdownStyle(
                              st.kind
                            )}`}
                          >
                            {st.label}
                          </span>
                          {isActive && (
                            <Check className="w-4 h-4 text-[#FF5D8F] shrink-0" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <span className="px-3 py-1.5 rounded-full border-2 border-[#EDE2FF] bg-white text-xs font-bold text-[#7A6685]">
              ยังไม่มีทริป
            </span>
          )}

          <button
            type="button"
            data-ui-sound="add"
            onClick={onOpenCreateTrip}
            className="cartoon-btn shrink-0 whitespace-nowrap px-3 sm:px-4 py-1.5 rounded-full bg-[#FFD166] text-[#6B4400] text-xs sm:text-sm font-bold border-2 border-[#F59E0B] shadow-[0_3px_0_#F59E0B] flex items-center gap-1.5 cursor-pointer"
          >
            <ThemedIcon name="nav-create" className="w-4 h-4 object-contain shrink-0" />
            <span>สร้างแพลน</span>
          </button>
        </div>

        {/* Theme, Notifications, Admin & Profile */}
        <div className="order-2 lg:order-3 ml-auto flex items-center gap-1 sm:gap-2 shrink-0">
          <ThemeSwitchButton />
          {notificationProps && <NotificationBell {...notificationProps} />}

          {isAdmin && (
            <Link
              href="/admin"
              className={
                isDark
                  ? "px-1.5 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#D4D4D8] hover:text-white hover:bg-white/[0.06] flex items-center gap-1.5 transition"
                  : "cartoon-btn px-2 sm:px-3 py-1.5 rounded-full bg-[#FFF3B0] text-[#7A5400] border-2 border-[#FFD166] shadow-[0_3px_0_#FFD166] text-xs font-bold flex items-center gap-1.5"
              }
            >
              <ThemedIcon name="nav-admin" className="w-4 h-4 object-contain shrink-0" />
              <span className="hidden sm:inline">Admin</span>
            </Link>
          )}

          <Link
            href="/profile"
            title={`${currentUser.displayName} — ดูโปรไฟล์`}
            aria-label={`โปรไฟล์ของ ${currentUser.displayName}`}
            className={
              isDark
                ? "flex items-center gap-1.5 pl-1 pr-2 sm:pl-1.5 sm:pr-2.5 py-0.5 sm:py-1 rounded-full bg-[#161920] hover:bg-[#1E232E] border border-white/15 hover:border-white/35 shadow-[0_2px_10px_rgba(0,0,0,0.45)] text-white/90 hover:text-white transition-all duration-150 shrink-0"
                : "cartoon-btn flex items-center gap-1.5 pl-1 pr-2 sm:pl-1.5 sm:pr-2.5 py-0.5 sm:py-1 rounded-full bg-white hover:bg-[#FFF5FA] border-2 border-[#FFD6E8] hover:border-[#FF8FAB] shadow-[0_3px_0_#F2DCE9] text-[#4A3B52] transition-colors shrink-0"
            }
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={currentUser.avatarUrl}
              alt={currentUser.displayName}
              className={
                isDark
                  ? "w-6 h-6 rounded-full object-cover border border-white/25 shrink-0"
                  : "w-6 h-6 rounded-full object-cover border border-[#FFD6E8] shrink-0"
              }
            />
            <span
              className={`text-[11px] sm:text-xs truncate ${
                isDark ? "font-semibold" : "font-extrabold"
              } ${
                isAdmin
                  ? "max-w-[72px] min-[400px]:max-w-[96px] sm:max-w-[148px]"
                  : "max-w-[96px] min-[400px]:max-w-[124px] sm:max-w-[148px]"
              }`}
            >
              {currentUser.displayName}
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
