"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  History,
  MapPin,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import BrownDoorLogoutButton from "@/components/auth/BrownDoorLogoutButton";
import {
  PlaneMascot,
  SparkleDecor,
  TravelBearMascot,
} from "@/components/cartoon/Mascots";
import TravelAtlasSection from "@/components/profile/TravelAtlasSection";
import ThemedIcon from "@/components/ui/ThemedIcon";
import ThemeSwitchButton from "@/components/ui/ThemeSwitchButton";
import { isUserTripMember, useTripAppStore } from "@/lib/store/trip-store";
import {
  getTripTimelineStatus,
  isTripActiveOrRecent,
} from "@/lib/utils/trip-dates";

type HistoryFilter = "all" | "active" | "archived";

export default function ProfilePage() {
  const router = useRouter();
  const store = useTripAppStore();
  const [filter, setFilter] = useState<HistoryFilter>("all");

  useEffect(() => {
    if (store.ready && !store.currentUser && !store.isSigningOut) {
      router.replace("/login?next=/profile");
    }
  }, [store.ready, store.currentUser, store.isSigningOut, router]);

  const myTrips = useMemo(() => {
    if (!store.currentUser) return [];
    return store.db.trips
      .filter((t) =>
        isUserTripMember(t, store.db.members, store.currentUser)
      )
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [store.db.trips, store.db.members, store.currentUser]);

  const activeCount = useMemo(
    () => myTrips.filter((t) => isTripActiveOrRecent(t, store.todayUtcMs)).length,
    [myTrips, store.todayUtcMs]
  );
  const archivedCount = myTrips.length - activeCount;

  const filteredTrips = useMemo(() => {
    if (filter === "active") {
      return myTrips.filter((t) => isTripActiveOrRecent(t, store.todayUtcMs));
    }
    if (filter === "archived") {
      return myTrips.filter((t) => !isTripActiveOrRecent(t, store.todayUtcMs));
    }
    return myTrips;
  }, [myTrips, filter, store.todayUtcMs]);

  const totalPlacesCount = useMemo(() => {
    const tripIds = new Set(myTrips.map((t) => t.id));
    return store.db.places.filter((p) => tripIds.has(p.tripId)).length;
  }, [myTrips, store.db.places]);

  useEffect(() => {
    if (store.ready) {
      import("@/components/auth/FloralPortalTransition").then((m) =>
        m.notifyAppPageReady()
      );
    }
  }, [store.ready]);

  if (!store.ready || !store.currentUser) {
    return <div className="min-h-screen" aria-busy="true" />;
  }

  if (store.isSuspended) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="cartoon-card max-w-md w-full p-6 text-center space-y-4 bg-white/95">
          <TravelBearMascot className="w-20 h-20 mx-auto" />
          <h1 className="text-xl font-extrabold text-[#9D2B54]">
            บัญชีถูกระงับการใช้งานชั่วคราว
          </h1>
          <div className="flex justify-center">
            <BrownDoorLogoutButton
              onSignOut={async () => {
                await store.signOut();
                router.replace("/login");
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col pb-2">
      <header className="sticky top-0 z-40 bg-[#FFF9F0]/96 border-b-2 border-[#F5D0E2] shadow-sm">
        <div className="max-w-[1200px] mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Link
              href="/"
              className="cartoon-btn px-2.5 sm:px-3.5 py-1.5 rounded-full bg-white border-2 border-[#BCE0FD] text-xs sm:text-sm font-bold text-[#075985] flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">กลับหน้าหลัก</span>
            </Link>
            {store.isAdmin && (
              <Link
                href="/admin"
                className="cartoon-btn px-2.5 sm:px-3 py-1.5 rounded-full bg-[#FFF3B0] text-[#7A5400] border-2 border-[#FFD166] text-xs font-bold flex items-center gap-1.5"
              >
                <ThemedIcon name="nav-admin" className="w-4 h-4 object-contain shrink-0" />
                <span className="hidden sm:inline">Admin</span>
              </Link>
            )}
          </div>

          <div className="hidden md:flex items-center gap-1.5">
            <PlaneMascot className="w-9 h-9" />
            <span className="font-extrabold text-base sm:text-lg text-[#4A3B52]">
              Puffy<span className="text-[#FF5D8F]">Profile</span>
            </span>
          </div>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ThemeSwitchButton />
            <BrownDoorLogoutButton
              onSignOut={async () => {
                await store.signOut();
                router.replace("/login");
              }}
            />
          </div>
        </div>
      </header>

      <main className="max-w-[1200px] w-full mx-auto px-3 sm:px-6 pt-5 space-y-5">
        {/* Profile Hero Card */}
        <section className="cartoon-card p-5 sm:p-6 bg-gradient-to-r from-[#FFE3EC]/85 via-[#FFF9F0] to-[#EDE2FF]/85">
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={store.currentUser.avatarUrl}
              alt={store.currentUser.displayName}
              className="w-20 h-20 rounded-3xl border-4 border-white shadow-md bg-white object-cover shrink-0"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#4A3B52]">
                  {store.currentUser.displayName}
                </h1>
                <SparkleDecor className="w-5 h-5" />
              </div>
              <p className="text-xs sm:text-sm text-[#6E5A78] mt-0.5">
                {store.currentUser.email}
              </p>
              <div className="flex flex-wrap gap-2 mt-2.5 text-xs font-bold">
                <span className="px-3 py-1 rounded-full bg-white border border-[#FFD6E8] text-[#9D2B54]">
                  ✈️ ทริปทั้งหมด {myTrips.length}
                </span>
                <span className="px-3 py-1 rounded-full bg-[#D6EEFF] border border-[#7CC6FE] text-[#075985]">
                  🌟 ปัจจุบัน ({activeCount})
                </span>
                <span className="px-3 py-1 rounded-full bg-[#EDE2FF] border border-[#B185DB] text-[#5B328A]">
                  📜 ประวัติ ({archivedCount})
                </span>
                <span className="px-3 py-1 rounded-full bg-[#FFF3B0] border border-[#FFD166] text-[#7A4E00]">
                  📍 สถานที่ {totalPlacesCount}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Cumulative Travel Atlas Map Section */}
        <TravelAtlasSection myTrips={myTrips} allPlaces={store.db.places} />

        {/* Trip History Section */}
        <section className="cartoon-card p-4 sm:p-6 bg-white/95 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <PlaneMascot className="w-9 h-9" />
              <h2 className="text-lg sm:text-xl font-extrabold text-[#4A3B52] flex items-center gap-2">
                <History className="w-5 h-5 text-[#B185DB]" />
                Trip History
              </h2>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "all" as HistoryFilter, label: `ทั้งหมด (${myTrips.length})` },
                { id: "active" as HistoryFilter, label: `ปัจจุบัน (${activeCount})` },
                { id: "archived" as HistoryFilter, label: `ประวัติ (${archivedCount})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilter(t.id)}
                  className={`cartoon-btn px-3 py-1.5 rounded-full text-xs font-bold border-2 cursor-pointer ${
                    filter === t.id
                      ? "bg-[#FF8FAB] text-white border-[#E05780] shadow-[0_3px_0_#E05780]"
                      : "bg-[#FFF9F0] text-[#5C4B66] border-[#F0D9E8]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {filteredTrips.length === 0 ? (
            <div className="text-center py-12 rounded-2xl border-2 border-dashed border-[#F0D9E8] space-y-2">
              <TravelBearMascot className="w-16 h-16 mx-auto" />
              <p className="text-sm font-bold text-[#6E5A78]">ยังไม่มีทริป</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredTrips.map((trip) => {
                const status = getTripTimelineStatus(trip, store.todayUtcMs);
                const tripMembers = store.db.members.filter(
                  (m) => m.tripId === trip.id
                );
                const tripPlaces = store.db.places.filter(
                  (p) => p.tripId === trip.id
                );
                const tripTotalExp = store.db.expenses
                  .filter((e) => e.tripId === trip.id)
                  .reduce((sum, e) => sum + e.amount, 0);

                const badgeStyle =
                  status.kind === "archived"
                    ? "bg-[#EDE2FF] text-[#5B328A] border-[#B185DB]"
                    : status.kind === "recent"
                      ? "bg-[#FFF3B0] text-[#92400E] border-[#FFD166]"
                      : status.kind === "ongoing"
                        ? "bg-[#DCFCE7] text-[#166534] border-[#6EE7B7]"
                        : "bg-[#D6EEFF] text-[#075985] border-[#7CC6FE]";

                return (
                  <div
                    key={trip.id}
                    className={`rounded-2xl p-4 border-2 transition-all flex flex-col justify-between gap-3 ${
                      status.kind === "archived"
                        ? "bg-[#FAF7FF] border-[#E5D4FF]"
                        : "bg-[#FFFDF9] border-[#FFD6E8]"
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {trip.coverGifUrl ? (
                            <div className="w-10 h-10 rounded-xl border-2 border-[#FFD6E8] overflow-hidden shrink-0 bg-[#FFF3B0]">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={trip.coverGifUrl}
                                alt={trip.title}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          ) : null}
                          <h3 className="font-extrabold text-base text-[#4A3B52] truncate">
                            {trip.title}
                          </h3>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${badgeStyle}`}
                        >
                          {status.label}
                        </span>
                      </div>

                      {trip.description ? (
                        <p className="text-xs text-[#6E5A78] line-clamp-2">
                          {trip.description}
                        </p>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#5C4B66]">
                        <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-full border border-[#F0E2EC]">
                          <Calendar className="w-3.5 h-3.5 text-[#FF8FAB]" />
                          {trip.startDate} → {trip.endDate}
                        </span>
                        <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-full border border-[#F0E2EC]">
                          <MapPin className="w-3.5 h-3.5 text-[#7CC6FE]" />
                          {tripPlaces.length} สถานที่
                        </span>
                        <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-full border border-[#F0E2EC]">
                          <Wallet className="w-3.5 h-3.5 text-[#F59E0B]" />
                          {tripTotalExp.toLocaleString()} {trip.currency}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-dashed border-[#E8D5E5] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[#8C7A96]" />
                        <div className="flex -space-x-2">
                          {tripMembers.slice(0, 5).map((m) => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              key={m.id}
                              src={m.profile.avatarUrl}
                              alt={m.profile.displayName}
                              title={m.profile.displayName}
                              className="w-6 h-6 rounded-full border-2 border-white bg-white"
                            />
                          ))}
                        </div>
                        <span className="text-[11px] font-bold text-[#6E5A78]">
                          {tripMembers.length} คน
                        </span>
                      </div>

                      <Link
                        href={`/?tripId=${trip.id}`}
                        className="cartoon-btn px-3.5 py-1.5 rounded-full bg-[#7CC6FE] text-white text-xs font-bold border-2 border-[#3B9AE1] shadow-[0_2px_0_#3B9AE1] inline-flex items-center gap-1"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        เปิดดูทริปนี้
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
