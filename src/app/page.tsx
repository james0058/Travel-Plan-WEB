"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Calendar, Camera, Edit3, History, Plus, QrCode, Sparkles, Trash2, Wallet } from "lucide-react";
import BrownDoorLogoutButton from "@/components/auth/BrownDoorLogoutButton";
import { notifyAppPageReady } from "@/components/auth/FloralPortalTransition";
import { SparkleDecor, TravelBearMascot } from "@/components/cartoon/Mascots";
import PastelTripMap from "@/components/map/PastelTripMap";
import AddPlaceModal from "@/components/trip/AddPlaceModal";
import CreateTripModal from "@/components/trip/CreateTripModal";
import DeleteTripModal from "@/components/trip/DeleteTripModal";
import EditTripCoverModal from "@/components/trip/EditTripCoverModal";
import EditTripDatesModal from "@/components/trip/EditTripDatesModal";
import InviteModal from "@/components/trip/InviteModal";
import ManageMembersModal from "@/components/trip/ManageMembersModal";
import MembersBar from "@/components/trip/MembersBar";
import {
  NotificationPermissionModal,
  NotificationToastStack,
  SoundPermissionModal,
} from "@/components/trip/NotificationCenter";
import { PayExpenseModal } from "@/components/trip/PayExpenseModal";
import TopNavbar from "@/components/trip/TopNavbar";
import TripCountdownBadge from "@/components/trip/TripCountdownBadge";
import TripRightPanel from "@/components/trip/TripRightPanel";
import MiniPodiumWidget from "@/components/trip/MiniPodiumWidget";
import { computeTripScoreboard } from "@/lib/utils/trip-scoreboard";
import {
  useTripNotifications,
  type TripNotificationItem,
  type TripToastItem,
} from "@/lib/hooks/useTripNotifications";
import {
  getUserTripRole,
  isUserTripMember,
  isUserTripOwner,
  useTripAppStore,
} from "@/lib/store/trip-store";
import {
  getExpenseMemberShare,
  isExpenseMemberSettled,
} from "@/lib/utils/expense-math";
import {
  getTripTimelineStatus,
  isTripActiveOrRecent,
} from "@/lib/utils/trip-dates";
import { useTheme } from "@/lib/theme/theme-provider";
import type { Place } from "@/types/trip";

function countTripDays(start: string, end: string): number {
  const s = new Date(start);
  const e = new Date(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 3;
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(1, Math.min(diff, 30));
}

function HomePageContent() {
  const { isDark } = useTheme();
  const router = useRouter();
  const store = useTripAppStore();
  const searchParams = useSearchParams();
  const queryTripId = searchParams.get("tripId") || "";

  const [selectedTripId, setSelectedTripId] = useState<string>("");
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);

  const [showCreateTrip, setShowCreateTrip] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showAddPlace, setShowAddPlace] = useState(false);
  const [showEditCover, setShowEditCover] = useState(false);
  const [soundPromptDismissed, setSoundPromptDismissed] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    try {
      return window.localStorage.getItem("puffytrip_sound_prompted") === "1";
    } catch {
      return true;
    }
  });
  const [showEditDates, setShowEditDates] = useState(false);
  const [showManageMembers, setShowManageMembers] = useState(false);
  const [showDeleteTrip, setShowDeleteTrip] = useState(false);
  const [editingPlace, setEditingPlace] = useState<Place | null>(null);
  const [quickPayExpenseId, setQuickPayExpenseId] = useState<string | null>(null);

  const notifCenter = useTripNotifications({
    ready: store.ready,
    db: store.db,
    currentUser: store.currentUser,
    todayUtcMs: store.todayUtcMs,
  });

  const handleOpenNotification = (
    item: Pick<TripNotificationItem | TripToastItem, "id" | "kind" | "tripId" | "expenseId" | "placeId">
  ) => {
    notifCenter.markAsRead(item.id);
    if (item.tripId) {
      setSelectedTripId(item.tripId);
    }
    if (item.expenseId) {
      setQuickPayExpenseId(item.expenseId);
    } else if (item.placeId) {
      setSelectedPlaceId(item.placeId);
    } else if (item.kind === "request_pending") {
      setShowManageMembers(true);
    }
  };

  const navbarNotificationProps = {
    notifications: notifCenter.notifications,
    unreadCount: notifCenter.unreadCount,
    browserSupported: notifCenter.browserSupported,
    needsIosHomeScreenInstall: notifCenter.needsIosHomeScreenInstall,
    browserPermission: notifCenter.browserPermission,
    browserAlertsEnabled: notifCenter.browserAlertsEnabled,
    onToggleBrowserAlerts: notifCenter.toggleBrowserAlerts,
    onMarkAllRead: notifCenter.markAllRead,
    onSelectNotification: handleOpenNotification,
  };

  useEffect(() => {
    if (store.ready && !store.currentUser && !store.isSigningOut) {
      const target = queryTripId ? `/login?next=/?tripId=${queryTripId}` : "/login";
      router.replace(target);
    }
  }, [store.ready, store.currentUser, store.isSigningOut, router, queryTripId]);

  const myTrips = useMemo(() => {
    if (!store.currentUser) return [];
    return store.db.trips.filter((t) =>
      isUserTripMember(t, store.db.members, store.currentUser)
    );
  }, [store.db.trips, store.db.members, store.currentUser]);

  const activeTrips = useMemo(
    () => myTrips.filter((t) => isTripActiveOrRecent(t, store.todayUtcMs)),
    [myTrips, store.todayUtcMs]
  );

  const activeTrip = useMemo(() => {
    const manualId = selectedTripId || queryTripId;
    if (manualId) {
      const found = myTrips.find((t) => t.id === manualId);
      if (found) return found;
    }
    return activeTrips[0] || null;
  }, [myTrips, activeTrips, selectedTripId, queryTripId]);

  const tripMembers = useMemo(
    () =>
      activeTrip
        ? store.db.members.filter((m) => m.tripId === activeTrip.id)
        : [],
    [store.db.members, activeTrip]
  );

  const tripRequests = useMemo(
    () =>
      activeTrip
        ? store.db.requests.filter((r) => r.tripId === activeTrip.id)
        : [],
    [store.db.requests, activeTrip]
  );

  const tripInvites = useMemo(
    () =>
      activeTrip
        ? store.db.invites.filter((i) => i.tripId === activeTrip.id)
        : [],
    [store.db.invites, activeTrip]
  );

  const tripPlaces = useMemo(
    () =>
      activeTrip
        ? store.db.places.filter((p) => p.tripId === activeTrip.id)
        : [],
    [store.db.places, activeTrip]
  );

  const tripExpenses = useMemo(
    () =>
      activeTrip
        ? store.db.expenses.filter((e) => e.tripId === activeTrip.id)
        : [],
    [store.db.expenses, activeTrip]
  );

  const tripPacking = useMemo(
    () =>
      activeTrip
        ? store.db.packingItems.filter((i) => i.tripId === activeTrip.id)
        : [],
    [store.db.packingItems, activeTrip]
  );

  useEffect(() => {
    if (store.ready) {
      notifyAppPageReady();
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
          <div className="space-y-1">
            <h1 className="text-xl font-extrabold text-[#9D2B54]">
              บัญชีถูกระงับการใช้งานชั่วคราว
            </h1>
            <p className="text-xs text-[#7D6B88]">
              {store.currentUser.email}
            </p>
          </div>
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

  if (!activeTrip) {
    return (
      <div className="flex flex-col pb-3">
        <TopNavbar
          currentUser={store.currentUser}
          isAdmin={store.isAdmin}
          trips={myTrips}
          todayUtcMs={store.todayUtcMs}
          activeTripId=""
          onSelectTrip={(id) => setSelectedTripId(id)}
          onOpenCreateTrip={() => setShowCreateTrip(true)}
          onSignOut={async () => {
            await store.signOut();
            router.replace("/login");
          }}
          notificationProps={navbarNotificationProps}
        />
        <NotificationToastStack
          toasts={notifCenter.toasts}
          onDismiss={notifCenter.dismissToast}
          onAction={handleOpenNotification}
        />
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="cartoon-card max-w-md w-full p-6 text-center space-y-4">
            <TravelBearMascot className="w-20 h-20 mx-auto" />
            <h1 className="text-xl font-extrabold text-[#4A3B52]">
              ยังไม่มีทริป
            </h1>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button
                type="button"
                data-ui-sound="add"
                onClick={() => setShowCreateTrip(true)}
                className="cartoon-btn px-4 py-2 rounded-full bg-[#FFD166] text-[#6B4400] text-xs font-bold border-2 border-[#F59E0B] shadow-[0_3px_0_#F59E0B] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                สร้างแพลนใหม่
              </button>
              {myTrips.length > 0 && (
                <Link
                  href="/profile"
                  className="cartoon-btn px-4 py-2 rounded-full bg-[#EDE2FF] text-[#5B328A] text-xs font-bold border-2 border-[#B185DB] flex items-center gap-1"
                >
                  <History className="w-4 h-4" />
                  ดูประวัติทริป
                </Link>
              )}
            </div>
          </div>
        </div>
        {showCreateTrip && (
          <CreateTripModal
            onClose={() => setShowCreateTrip(false)}
            onCreate={(input) => {
              const created = store.createTrip(input);
              setSelectedTripId(created.id);
            }}
          />
        )}
        {notifCenter.shouldShowPermissionPrompt && (
          <NotificationPermissionModal
            needsIosHomeScreenInstall={notifCenter.needsIosHomeScreenInstall}
            onAllow={notifCenter.toggleBrowserAlerts}
            onLater={notifCenter.dismissPermissionPrompt}
          />
        )}
      </div>
    );
  }

  const isOwner = isUserTripOwner(activeTrip, tripMembers, store.currentUser);
  const myTripRole = getUserTripRole(activeTrip, tripMembers, store.currentUser);
  const isMember = myTripRole !== null;
  const canEditTrip = isMember && myTripRole !== "viewer";
  const canManageMembers = isOwner || myTripRole === "co_owner";
  const dayCount = countTripDays(activeTrip.startDate, activeTrip.endDate);
  const isArchivedTrip = !isTripActiveOrRecent(activeTrip, store.todayUtcMs);
  const tripTimeline = getTripTimelineStatus(activeTrip, store.todayUtcMs);

  const myUnpaidExpenses = store.currentUser
    ? tripExpenses
        .filter((exp) => {
          if (!exp.splitAmong?.includes(store.currentUser!.id)) return false;
          if (isExpenseMemberSettled(exp, store.currentUser!.id)) return false;
          return getExpenseMemberShare(exp, store.currentUser!.id) > 0;
        })
        .map((exp) => ({
          expense: exp,
          share: getExpenseMemberShare(exp, store.currentUser!.id),
        }))
    : [];
  const myUnpaidTotal = myUnpaidExpenses.reduce((sum, item) => sum + item.share, 0);
  const quickPayExpense = quickPayExpenseId
    ? tripExpenses.find((e) => e.id === quickPayExpenseId) || null
    : null;

  return (
    <div className="flex flex-col pb-2">
      <TopNavbar
        currentUser={store.currentUser}
        isAdmin={store.isAdmin}
        trips={myTrips}
        todayUtcMs={store.todayUtcMs}
        activeTripId={activeTrip.id}
        onSelectTrip={(id) => {
          setSelectedTripId(id);
          setSelectedPlaceId(null);
        }}
        onOpenCreateTrip={() => setShowCreateTrip(true)}
        onSignOut={async () => {
          await store.signOut();
          router.replace("/login");
        }}
        notificationProps={navbarNotificationProps}
      />

      <NotificationToastStack
        toasts={notifCenter.toasts}
        onDismiss={notifCenter.dismissToast}
        onAction={handleOpenNotification}
      />

      <main className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-4 space-y-4">
        {isArchivedTrip && (
          <div className="cartoon-card px-4 py-2.5 bg-[#EDE2FF]/90 border-[#B185DB] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#5B328A] flex items-center gap-1.5">
              <History className="w-4 h-4" />
              ประวัติทริป
            </span>
            <Link
              href="/profile"
              className="px-3 py-1 rounded-full bg-white text-[#5B328A] text-xs font-bold border border-[#B185DB]"
            >
              กลับหน้า Profile
            </Link>
          </div>
        )}

        {/* Trip Hero Header */}
        <section
          className={
            isDark
              ? "border-b border-white/[0.08] pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-4"
              : "cartoon-card p-3.5 sm:p-5 bg-gradient-to-r from-[#FFE3EC]/85 via-[#FFF9F0] to-[#D6EEFF]/85 relative overflow-hidden flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-4"
          }
        >
          {/* Left Group: Cover + Title + (Mobile: Countdown & Delete | Desktop: Metadata & Countdown) */}
          <div className="flex items-stretch sm:items-center gap-3 sm:gap-4 flex-1 min-w-0">
            {canEditTrip ? (
              <button
                type="button"
                onClick={() => setShowEditCover(true)}
                title="แก้ไขรูปปกทริป"
                className="relative group shrink-0 self-center cursor-pointer rounded-2xl focus:outline-none"
              >
                {activeTrip.coverGifUrl ? (
                  <div
                    className={
                      isDark
                        ? "w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl border border-white/15 overflow-hidden bg-[#161920]"
                        : "w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-white shadow-md overflow-hidden bg-[#FFF3B0]"
                    }
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeTrip.coverGifUrl}
                      alt={activeTrip.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : isDark ? (
                  <div className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl border border-white/15 bg-[#1B1F28] flex items-center justify-center text-lg font-bold tracking-wider text-white uppercase">
                    {activeTrip.title.trim().slice(0, 2) || "PT"}
                  </div>
                ) : (
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-white shadow-md bg-[#FFF3B0]/70 flex items-center justify-center">
                    <TravelBearMascot className="w-14 h-14 sm:w-16 sm:h-16" />
                  </div>
                )}
                <span
                  className={
                    isDark
                      ? "absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#242832] text-white border border-white/25 shadow flex items-center justify-center group-hover:scale-110 transition-transform"
                      : "absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#FF8FAB] text-white border-2 border-white shadow flex items-center justify-center group-hover:scale-110 transition-transform"
                  }
                >
                  <Camera className="w-3.5 h-3.5" />
                </span>
              </button>
            ) : activeTrip.coverGifUrl ? (
              <div
                className={
                  isDark
                    ? "w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl border border-white/15 overflow-hidden shrink-0 self-center bg-[#161920]"
                    : "w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-white shadow-md overflow-hidden shrink-0 self-center bg-[#FFF3B0]"
                }
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeTrip.coverGifUrl}
                  alt={activeTrip.title}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : isDark ? (
              <div className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl border border-white/15 bg-[#1B1F28] flex items-center justify-center text-lg font-bold tracking-wider text-white uppercase shrink-0 self-center">
                {activeTrip.title.trim().slice(0, 2) || "PT"}
              </div>
            ) : (
              <TravelBearMascot className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 self-center" />
            )}

            <div className="flex-1 min-w-0 flex flex-col justify-between sm:justify-center py-0.5 sm:py-0 gap-1.5">
              <div>
                <div className="flex items-center gap-2 min-w-0">
                  <h1
                    className={
                      isDark
                        ? "text-lg sm:text-2xl font-semibold tracking-tight text-white truncate"
                        : "text-lg sm:text-2xl font-extrabold text-[#4A3B52] truncate"
                    }
                  >
                    {activeTrip.title}
                  </h1>
                  {!isDark && <SparkleDecor className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />}
                </div>
                {activeTrip.description ? (
                  <p className="text-xs sm:text-sm text-[#5C4B66] mt-0.5 max-w-2xl truncate">
                    {activeTrip.description}
                  </p>
                ) : null}
              </div>

              {/* Mobile-only: Countdown + Delete beside bottom half of cover */}
              <div className="flex sm:hidden flex-wrap items-center gap-2">
                <TripCountdownBadge kind={tripTimeline.kind} label={tripTimeline.label} />

                {isOwner && (
                  <button
                    type="button"
                    onClick={() => setShowDeleteTrip(true)}
                    className="cartoon-btn px-2.5 py-1 rounded-full bg-[#FFE3EC] hover:bg-[#FFD6E8] text-[#9D2B54] border-2 border-[#FF8FAB] shadow-[0_2px_0_#FF8FAB] text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>ลบทริป</span>
                  </button>
                )}
              </div>

              {/* Desktop-only: Date + Place count + Countdown directly under title */}
              {isDark ? (
                <div className="hidden sm:flex flex-wrap items-center gap-2.5 text-xs text-[#9CA3AF]">
                  {canEditTrip ? (
                    <button
                      type="button"
                      onClick={() => setShowEditDates(true)}
                      title="แก้ไขช่วงเวลาทริป"
                      className="inline-flex items-center gap-1 hover:text-white transition cursor-pointer whitespace-nowrap"
                    >
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {activeTrip.startDate} — {activeTrip.endDate} ({dayCount} วัน)
                      </span>
                      <Edit3 className="w-3 h-3 opacity-70 shrink-0" />
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      {activeTrip.startDate} — {activeTrip.endDate} ({dayCount} วัน)
                    </span>
                  )}
                  <span className="text-white/25">·</span>
                  <span className="whitespace-nowrap">{tripPlaces.length} สถานที่</span>
                  <span className="text-white/25">·</span>
                  <TripCountdownBadge kind={tripTimeline.kind} label={tripTimeline.label} />
                </div>
              ) : (
                <div className="hidden sm:flex flex-wrap items-center gap-2 text-xs font-bold">
                  {canEditTrip ? (
                    <button
                      type="button"
                      onClick={() => setShowEditDates(true)}
                      title="แก้ไขช่วงเวลาทริป"
                      className="cartoon-btn inline-flex items-center gap-1.5 bg-white hover:bg-[#FFF5FA] px-2.5 py-1 rounded-full border border-[#FFD6E8] text-[#9D2B54] cursor-pointer whitespace-nowrap"
                    >
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {activeTrip.startDate} → {activeTrip.endDate} ({dayCount} วัน)
                      </span>
                      <Edit3 className="w-3 h-3 opacity-80 shrink-0" />
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 bg-white/90 px-2.5 py-1 rounded-full border border-[#FFD6E8] text-[#9D2B54] whitespace-nowrap">
                      <Calendar className="w-3.5 h-3.5 shrink-0" />
                      {activeTrip.startDate} → {activeTrip.endDate} ({dayCount} วัน)
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 bg-white/90 px-2.5 py-1 rounded-full border border-[#BCE0FD] text-[#075985] whitespace-nowrap">
                    <Sparkles className="w-3.5 h-3.5 text-[#7CC6FE] shrink-0" />
                    ปักหมุดแล้ว {tripPlaces.length} สถานที่
                  </span>
                  <TripCountdownBadge kind={tripTimeline.kind} label={tripTimeline.label} />
                </div>
              )}
            </div>
          </div>

          {/* Mobile-only Row 2: Below cover image — Date + Place count in ONE single line */}
          {isDark ? (
            <div className="flex sm:hidden flex-nowrap items-center gap-2 w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden text-[11px] text-[#9CA3AF]">
              {canEditTrip ? (
                <button
                  type="button"
                  onClick={() => setShowEditDates(true)}
                  title="แก้ไขช่วงเวลาทริป"
                  className="inline-flex items-center gap-1 hover:text-white transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {activeTrip.startDate} — {activeTrip.endDate} ({dayCount} วัน)
                  </span>
                  <Edit3 className="w-3 h-3 opacity-70 shrink-0" />
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  {activeTrip.startDate} — {activeTrip.endDate} ({dayCount} วัน)
                </span>
              )}
              <span className="text-white/25 shrink-0">·</span>
              <span className="whitespace-nowrap shrink-0">{tripPlaces.length} สถานที่</span>
            </div>
          ) : (
            <div className="flex sm:hidden flex-nowrap items-center gap-1.5 w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden text-[10.5px] font-bold">
              {canEditTrip ? (
                <button
                  type="button"
                  onClick={() => setShowEditDates(true)}
                  title="แก้ไขช่วงเวลาทริป"
                  className="cartoon-btn inline-flex items-center gap-1 bg-white hover:bg-[#FFF5FA] px-2 py-0.5 rounded-full border border-[#FFD6E8] text-[#9D2B54] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Calendar className="w-3 h-3 shrink-0" />
                  <span>
                    {activeTrip.startDate} → {activeTrip.endDate} ({dayCount} วัน)
                  </span>
                  <Edit3 className="w-3 h-3 opacity-80 shrink-0" />
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 bg-white/90 px-2 py-0.5 rounded-full border border-[#FFD6E8] text-[#9D2B54] whitespace-nowrap shrink-0">
                  <Calendar className="w-3 h-3 shrink-0" />
                  {activeTrip.startDate} → {activeTrip.endDate} ({dayCount} วัน)
                </span>
              )}
              <span className="inline-flex items-center gap-1 bg-white/90 px-2 py-0.5 rounded-full border border-[#BCE0FD] text-[#075985] whitespace-nowrap shrink-0">
                <Sparkles className="w-3 h-3 text-[#7CC6FE] shrink-0" />
                <span>{tripPlaces.length} สถานที่</span>
              </span>
            </div>
          )}

          {/* Desktop-only Far-Right Delete Button */}
          {isOwner && (
            <button
              type="button"
              onClick={() => setShowDeleteTrip(true)}
              className="hidden sm:flex cartoon-btn px-3 py-1.5 rounded-full bg-[#FFE3EC] hover:bg-[#FFD6E8] text-[#9D2B54] border-2 border-[#FF8FAB] shadow-[0_2px_0_#FF8FAB] text-xs font-bold items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>ลบทริป</span>
            </button>
          )}
        </section>

        {myUnpaidExpenses.length > 0 && (
          <section className="cartoon-card px-4 py-3 bg-gradient-to-r from-[#FFE3EC] via-[#FFF6FA] to-[#E0F2FE] border-2 border-[#FF8FAB] flex flex-wrap items-center justify-between gap-2.5 animate-pop-in">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-[#FF8FAB] text-white flex items-center justify-center shrink-0 shadow-[0_2px_0_#E05780]">
                <Wallet className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-extrabold text-[#9D2B54]">
                  คุณมียอดค้างจ่าย {myUnpaidExpenses.length} บิล (รวม{" "}
                  {myUnpaidTotal.toFixed(2).replace(/\.00$/, "")} {activeTrip.currency})
                </p>
                <p className="text-[11px] font-semibold text-[#6E5A78]">
                  กดปุ่ม &ldquo;จ่ายเงิน&rdquo; เพื่อดูเลขบัญชี / PromptPay / QR Code หรือกดยืนยันจ่ายแล้ว
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {myUnpaidExpenses.map(({ expense, share }) => {
                const payer = tripMembers.find((m) => m.userId === expense.paidBy)?.profile;
                const shareLabel = share.toFixed(2).replace(/\.00$/, "");
                return (
                  <button
                    key={expense.id}
                    type="button"
                    onClick={() => setQuickPayExpenseId(expense.id)}
                    className="cartoon-btn px-3.5 py-1.5 rounded-full bg-[#FF477E] hover:bg-[#E0356B] text-white border-2 border-[#9D2B54] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-[0_3px_0_#9D2B54]"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>
                      จ่ายเงิน: {expense.title} ({shareLabel} {expense.currency}
                      {payer ? ` • ให้ ${payer.displayName}` : ""})
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* RESPONSIVE WORKSPACE:
            Desktop (lg+): Top = Members, Bottom-Left = Map, Bottom-Right = Trip Plan
            Mobile (<lg): Top = Map, Middle = Members, Bottom = Trip Plan */}
        <div className="flex flex-col lg:grid lg:grid-cols-12 gap-4 items-stretch">
          <div className="order-2 lg:order-1 lg:col-span-12">
            <MembersBar
              members={tripMembers}
              requests={tripRequests}
              currentUser={store.currentUser}
              isOwner={isOwner}
              isMember={isMember}
              canInvite={canEditTrip}
              canApproveRequests={canManageMembers}
              canManageMembers={canManageMembers}
              onOpenInvite={() => setShowInviteModal(true)}
              onOpenManageMembers={() => setShowManageMembers(true)}
              onRespondRequest={store.respondJoinRequest}
              onSendJoinRequest={() => store.sendJoinRequest(activeTrip.id)}
            />
          </div>

          <div className="order-1 lg:order-2 lg:col-span-6">
            <PastelTripMap
              places={tripPlaces}
              tripCountries={activeTrip.countries}
              selectedPlaceId={selectedPlaceId}
              onSelectPlace={setSelectedPlaceId}
              topLeftOverlay={
                <MiniPodiumWidget
                  entries={computeTripScoreboard(tripExpenses, tripMembers)}
                />
              }
            />
          </div>

          <div className="order-3 lg:order-3 lg:col-span-6">
            <TripRightPanel
              key={activeTrip.id}
              trip={activeTrip}
              dayCount={dayCount}
              places={tripPlaces}
              members={tripMembers}
              expenses={tripExpenses}
              packingItems={tripPacking}
              currentUser={store.currentUser}
              googleClientId={store.googleClientId}
              isMember={canEditTrip}
              isOwner={isOwner}
              selectedPlaceId={selectedPlaceId}
              onSelectPlace={setSelectedPlaceId}
              onOpenAddPlace={() => {
                setEditingPlace(null);
                setShowAddPlace(true);
              }}
              onOpenDeleteTrip={() => setShowDeleteTrip(true)}
              onEditPlace={(place) => {
                setEditingPlace(place);
                setShowAddPlace(true);
              }}
              onDeletePlace={store.deletePlace}
              onToggleVote={store.togglePlaceVote}
              onMovePlaceToDay={(placeId, day) =>
                store.updatePlace(placeId, { dayNumber: day })
              }
              onUpdatePlace={store.updatePlace}
              onAddExpense={store.addExpense}
              onUpdateExpense={store.updateExpense}
              onToggleExpenseSettled={store.toggleExpenseSettled}
              onDeleteExpense={store.deleteExpense}
              onAddPacking={store.addPackingItem}
              onTogglePacking={store.togglePackingItem}
              onDeletePacking={store.deletePackingItem}
              onUpdateTrip={(patch) => store.updateTrip(activeTrip.id, patch)}
            />
          </div>
        </div>
      </main>

      {showCreateTrip && (
        <CreateTripModal
          onClose={() => setShowCreateTrip(false)}
          onCreate={(input) => {
            const created = store.createTrip(input);
            setSelectedTripId(created.id);
          }}
        />
      )}

      {showEditCover && (
        <EditTripCoverModal
          trip={activeTrip}
          onClose={() => setShowEditCover(false)}
          onSave={(nextUrl) =>
            store.updateTrip(activeTrip.id, {
              coverGifUrl: nextUrl || undefined,
            })
          }
        />
      )}

      {showEditDates && (
        <EditTripDatesModal
          trip={activeTrip}
          onClose={() => setShowEditDates(false)}
          onSave={(startDate, endDate) =>
            store.updateTrip(activeTrip.id, { startDate, endDate })
          }
        />
      )}

      {showManageMembers && (
        <ManageMembersModal
          trip={activeTrip}
          members={tripMembers}
          isOwner={isOwner}
          onClose={() => setShowManageMembers(false)}
          onChangeRole={(memberId, role) =>
            store.updateTripMemberRole(activeTrip.id, memberId, role)
          }
          onRemoveMember={(memberId) =>
            store.removeTripMember(activeTrip.id, memberId)
          }
        />
      )}

      {showDeleteTrip && isOwner && (
        <DeleteTripModal
          trip={activeTrip}
          onClose={() => setShowDeleteTrip(false)}
          onConfirmDelete={() => {
            store.deleteTripAsOwner(activeTrip.id);
            setSelectedTripId("");
            setSelectedPlaceId(null);
          }}
        />
      )}

      {showInviteModal && (
        <InviteModal
          trip={activeTrip}
          invites={tripInvites}
          onClose={() => setShowInviteModal(false)}
          onSendEmailInvite={(email) =>
            store.sendDirectInvite(activeTrip.id, email)
          }
        />
      )}

      {showAddPlace && (
        <AddPlaceModal
          trip={activeTrip}
          dayCount={dayCount}
          initialPlace={editingPlace}
          currentUser={store.currentUser}
          googleClientId={store.googleClientId}
          onClose={() => {
            setShowAddPlace(false);
            setEditingPlace(null);
          }}
          onSave={(data) => {
            if (editingPlace) {
              store.updatePlace(editingPlace.id, data);
            } else {
              const created = store.addPlace(data);
              setSelectedPlaceId(created.id);
            }
          }}
        />
      )}

      {quickPayExpense && store.currentUser && (
        <PayExpenseModal
          trip={activeTrip}
          expense={quickPayExpense}
          expenses={tripExpenses}
          members={tripMembers}
          currentUser={store.currentUser}
          currentUserId={store.currentUser.id}
          googleClientId={store.googleClientId}
          canManageAll={isOwner}
          onClose={() => setQuickPayExpenseId(null)}
          onToggleSettled={store.toggleExpenseSettled}
          onUpdateExpense={store.updateExpense}
        />
      )}

      {notifCenter.shouldShowPermissionPrompt && (
        <NotificationPermissionModal
          needsIosHomeScreenInstall={notifCenter.needsIosHomeScreenInstall}
          onAllow={notifCenter.toggleBrowserAlerts}
          onLater={notifCenter.dismissPermissionPrompt}
        />
      )}

      {!notifCenter.shouldShowPermissionPrompt && !soundPromptDismissed && (
        <SoundPermissionModal
          onAllow={() => {
            import("@/lib/utils/map-sound").then((m) => m.unlockAudioWithChime());
            try {
              window.localStorage.setItem("puffytrip_sound_prompted", "1");
            } catch {
              // Ignore storage errors
            }
            setSoundPromptDismissed(true);
          }}
          onLater={() => {
            try {
              window.localStorage.setItem("puffytrip_sound_prompted", "1");
            } catch {
              // Ignore storage errors
            }
            setSoundPromptDismissed(true);
          }}
        />
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen" aria-busy="true" />}>
      <HomePageContent />
    </Suspense>
  );
}
