"use client";

import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Ban,
  Calendar,
  Compass,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Wallet,
  X,
} from "lucide-react";
import { TravelBearMascot } from "@/components/cartoon/Mascots";
import {
  ACTIVITY_FILTER_OPTIONS,
  MAX_ACTIVITY_LOGS_PER_USER,
  formatAdminTimestamp,
  getLogBadge,
  type ActivityFilterGroup,
} from "@/lib/constants/activity-log";
import { PLACE_CATEGORIES } from "@/lib/constants/categories";
import { PlaceIcon } from "@/components/ui/PlaceIcon";
import type { SharedTripDatabase } from "@/lib/store/seed-demo";
import { getUserTripRole, isUserTripMember } from "@/lib/store/trip-store";
import { safeDecodeText } from "@/lib/utils/decode-text";
import { getPlacePhotoSrc } from "@/lib/utils/maps-url";
import type {
  ActivityLog,
  RegisteredUser,
  TripMemberRole,
  UserAccessTrace,
} from "@/types/trip";

interface UserActivityModalProps {
  account: RegisteredUser;
  accessTrace?: UserAccessTrace | null;
  initialLogs?: ActivityLog[];
  db: SharedTripDatabase;
  isSelf: boolean;
  onToggleAccountStatus: (userId: string, nextStatus: "active" | "suspended") => void;
  onFetchUserLogs: (email: string) => Promise<{
    logs: ActivityLog[];
    userCounts: Record<string, number>;
    totalCount: number;
    maxPerUser: number;
  }>;
  onClearUserLogs: (
    email: string,
    olderThanDays?: number
  ) => Promise<{
    deletedCount?: number;
    userCounts?: Record<string, number>;
    totalCount?: number;
  }>;
  onClose: () => void;
}

type ModalViewTab = "timeline" | "summary";

const TRIP_ROLE_LABEL: Record<TripMemberRole, { label: string; cls: string }> = {
  owner: { label: "หัวหน้าทริป", cls: "bg-[#FFF3B0] text-[#7A5400] border-[#FFD166]" },
  co_owner: { label: "รองหัวหน้า", cls: "bg-[#EDE2FF] text-[#5B328A] border-[#C4B5FD]" },
  member: { label: "สมาชิก", cls: "bg-[#D6EEFF] text-[#075985] border-[#93C5FD]" },
  viewer: { label: "ผู้ชม", cls: "bg-[#F3F4F6] text-[#4B5563] border-[#D1D5DB]" },
};

function UserActivityModal({
  account,
  accessTrace,
  initialLogs,
  db,
  isSelf,
  onToggleAccountStatus,
  onFetchUserLogs,
  onClearUserLogs,
  onClose,
}: UserActivityModalProps) {
  const hasInitialLogs = Boolean(initialLogs && initialLogs.length > 0);
  const [viewTab, setViewTab] = useState<ModalViewTab>("timeline");
  const [filterGroup, setFilterGroup] = useState<ActivityFilterGroup>("all");
  const [searchText, setSearchText] = useState("");
  const deferredSearch = useDeferredValue(searchText);
  const [visibleCount, setVisibleCount] = useState(40);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});
  const [serverLogs, setServerLogs] = useState<ActivityLog[] | null>(
    hasInitialLogs ? initialLogs! : null
  );
  const [maxPerUser, setMaxPerUser] = useState(MAX_ACTIVITY_LOGS_PER_USER);
  const [loadingLogs, setLoadingLogs] = useState(!hasInitialLogs);
  const [confirmClearMode, setConfirmClearMode] = useState<"all" | "30d" | null>(null);
  const [clearing, setClearing] = useState(false);
  const [clearNotice, setClearNotice] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const emailLower = account.email.trim().toLowerCase();
  const fetchUserLogsRef = useRef(onFetchUserLogs);
  useEffect(() => {
    fetchUserLogsRef.current = onFetchUserLogs;
  }, [onFetchUserLogs]);

  const loadUserLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await fetchUserLogsRef.current(emailLower);
      setServerLogs(res.logs || []);
      if (res.maxPerUser) setMaxPerUser(res.maxPerUser);
    } catch {
      setServerLogs(null);
    } finally {
      setLoadingLogs(false);
    }
  }, [emailLower]);

  useEffect(() => {
    let active = true;
    fetchUserLogsRef
      .current(emailLower)
      .then((res) => {
        if (!active) return;
        setServerLogs(res.logs || []);
        if (res.maxPerUser) setMaxPerUser(res.maxPerUser);
      })
      .catch(() => {
        if (active) setServerLogs(null);
      })
      .finally(() => {
        if (active) setLoadingLogs(false);
      });
    return () => {
      active = false;
    };
  }, [emailLower]);

  const matchesAccount = useMemo(
    () => (userId?: string | null, email?: string | null) =>
      (!!userId && userId === account.id) ||
      (!!email && email.trim().toLowerCase() === emailLower),
    [account.id, emailLower]
  );

  const userTrips = useMemo(() => {
    return db.trips
      .map((trip) => {
        const tripMembers = db.members.filter((m) => m.tripId === trip.id);
        if (!isUserTripMember(trip, tripMembers, account)) return null;
        const role = getUserTripRole(trip, tripMembers, account) || "member";
        return { trip, role };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [db.trips, db.members, account]);

  const userPlaces = useMemo(
    () =>
      db.places
        .filter((p) => matchesAccount(p.addedBy.id, p.addedBy.email))
        .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")),
    [db.places, matchesAccount]
  );

  const userExpenses = useMemo(
    () =>
      db.expenses
        .filter(
          (e) =>
            e.paidBy === account.id ||
            e.splitAmong.includes(account.id) ||
            (e.settledBy || []).includes(account.id)
        )
        .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")),
    [db.expenses, account.id]
  );

  const timelineEntries = useMemo(() => {
    const sourceLogs =
      serverLogs !== null
        ? serverLogs
        : (db.activityLogs || []).filter(
            (l) => l.actorEmail.trim().toLowerCase() === emailLower
          );
    return [...sourceLogs].sort((a, b) =>
      (b.createdAt || "").localeCompare(a.createdAt || "")
    );
  }, [serverLogs, db.activityLogs, emailLower]);

  const filteredTimeline = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return timelineEntries.filter((entry) => {
      const badge = getLogBadge(entry.action);
      if (filterGroup !== "all" && badge.group !== filterGroup) return false;
      if (
        q &&
        !entry.detail.toLowerCase().includes(q) &&
        !badge.label.toLowerCase().includes(q) &&
        !(entry.ip || "").toLowerCase().includes(q) &&
        !(entry.url || "").toLowerCase().includes(q) &&
        !(entry.userAgent || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [timelineEntries, filterGroup, deferredSearch]);

  useEffect(() => {
    if (viewTab !== "timeline") return;
    const sentinel = sentinelRef.current;
    const root = scrollContainerRef.current;
    if (!sentinel || !root || visibleCount >= filteredTimeline.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + 50, filteredTimeline.length));
        }
      },
      { root, rootMargin: "160px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [viewTab, visibleCount, filteredTimeline.length]);

  const tripNameById = useMemo(
    () => new Map(db.trips.map((t) => [t.id, t.title])),
    [db.trips]
  );

  const handleConfirmClear = async () => {
    if (!confirmClearMode) return;
    setClearing(true);
    setClearNotice(null);
    try {
      const olderDays = confirmClearMode === "30d" ? 30 : undefined;
      const result = await onClearUserLogs(emailLower, olderDays);
      setConfirmClearMode(null);
      await loadUserLogs();
      setClearNotice(`ล้างประวัติไปแล้ว ${result.deletedCount ?? 0} รายการ`);
    } catch (err) {
      setClearNotice(
        err instanceof Error ? err.message : "ล้างประวัติกิจกรรมไม่สำเร็จ"
      );
    } finally {
      setClearing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#3F2E49]/50 overscroll-contain"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="cartoon-card w-full max-w-2xl max-h-[88vh] flex flex-col bg-[#FFFDF9] overflow-hidden border-2 border-[#FF8FAB] shadow-[0_10px_0_#F5C2D7]"
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-4 bg-gradient-to-r from-[#FFF0F6] via-[#FFF9EC] to-[#EFF7FF] border-b-2 border-[#F5D6E6] flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {account.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={account.avatarUrl}
                alt={account.displayName}
                referrerPolicy="no-referrer"
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 border-[#FF8FAB] bg-white shrink-0 object-cover"
              />
            ) : (
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 border-[#FF8FAB] bg-[#FFE3EC] text-[#9D2B54] font-extrabold text-lg flex items-center justify-center shrink-0">
                {(account.displayName || account.email).charAt(0).toUpperCase()}
              </div>
            )}

            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="text-base sm:text-lg font-extrabold text-[#4A3B52] truncate">
                  {account.displayName}
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    account.role === "admin"
                      ? "bg-[#EDE2FF] text-[#5B328A] border border-[#B185DB]"
                      : "bg-[#D6EEFF] text-[#075985]"
                  }`}
                >
                  {account.role === "admin" ? "Admin" : "User"}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    account.status === "active"
                      ? "bg-[#D8F8E8] text-[#166534]"
                      : "bg-[#FFE3EC] text-[#9D2B54]"
                  }`}
                >
                  {account.status === "active" ? "ใช้งานปกติ" : "ถูกระงับ"}
                </span>
              </div>
              <p className="text-xs text-[#7D6B88] truncate">{account.email}</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#8E7C99]">
                <span>เริ่มใช้งาน: {formatAdminTimestamp(account.firstSeenAt)}</span>
                <span>•</span>
                <span>ล่าสุด: {formatAdminTimestamp(account.lastLoginAt)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isSelf && account.role !== "admin" && (
              <button
                type="button"
                onClick={() =>
                  onToggleAccountStatus(
                    account.id,
                    account.status === "active" ? "suspended" : "active"
                  )
                }
                className={`cartoon-btn px-2.5 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer border-2 ${
                  account.status === "active"
                    ? "bg-[#FFE3EC] text-[#9D2B54] border-[#FF8FAB]"
                    : "bg-[#D8F8E8] text-[#166534] border-[#6EE7B7]"
                }`}
              >
                {account.status === "active" ? (
                  <>
                    <Ban className="w-3.5 h-3.5" />
                    ระงับ
                  </>
                ) : (
                  <>
                    <UserCheck className="w-3.5 h-3.5" />
                    เปิดใช้งาน
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              data-ui-sound="cancel"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="cartoon-btn w-8 h-8 rounded-full bg-[#FFE3EC] hover:bg-[#FFD6E8] border-2 border-[#FFB5CC] shadow-[0_2px_0_#FF8FAB] text-[#9D2B54] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Summary Quick Stats */}
        <div className="px-4 sm:px-5 py-2.5 bg-white border-b border-[#F3E6F6] grid grid-cols-4 gap-2 text-center">
          <div className="p-2 rounded-2xl bg-[#EFF7FF] border border-[#CBE7FF]">
            <p className="text-[10px] font-bold text-[#075985]">เข้าสู่ระบบ</p>
            <p className="text-sm font-extrabold text-[#0C4A6E]">{account.loginCount} ครั้ง</p>
          </div>
          <div className="p-2 rounded-2xl bg-[#FFF6D6] border border-[#FFE08A]">
            <p className="text-[10px] font-bold text-[#7A5400]">ทริปที่ร่วม</p>
            <p className="text-sm font-extrabold text-[#5C3D00]">{userTrips.length} ทริป</p>
          </div>
          <div className="p-2 rounded-2xl bg-[#E8FFF2] border border-[#A7F3D0]">
            <p className="text-[10px] font-bold text-[#166534]">ปักหมุดสถานที่</p>
            <p className="text-sm font-extrabold text-[#14532D]">{userPlaces.length} แห่ง</p>
          </div>
          <div className="p-2 rounded-2xl bg-[#F5EEFF] border border-[#DDD6FE]">
            <p className="text-[10px] font-bold text-[#5B328A]">โควตา Logs</p>
            <p className="text-sm font-extrabold text-[#4C1D95]">
              {timelineEntries.length.toLocaleString()} / {maxPerUser.toLocaleString()}
            </p>
          </div>
        </div>

        {/* Network & Security Trace Strip */}
        {(accessTrace || account.lastIp || account.lastUrl) && (
          <div className="px-4 sm:px-5 py-2 bg-[#F8FBFF] border-b border-[#DCEEFF] flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#D6EEFF] text-[#075985] font-extrabold font-mono">
                <Globe className="w-3 h-3" />
                IP: {accessTrace?.lastIp || account.lastIp || "-"}
              </span>
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#CBE7FF] text-[#1E3A8A] font-bold font-mono max-w-[260px] truncate"
                title={accessTrace?.lastUrl || account.lastUrl || "-"}
              >
                <Link2 className="w-3 h-3 shrink-0" />
                {accessTrace?.lastMethod ? `${accessTrace.lastMethod} ` : ""}
                {accessTrace?.lastUrl || account.lastUrl || "-"}
              </span>
              {(accessTrace?.lastUserAgent || account.lastUserAgent) && (
                <span
                  className="text-[#6B5A78] truncate max-w-[220px]"
                  title={accessTrace?.lastUserAgent || account.lastUserAgent}
                >
                  • {accessTrace?.lastUserAgent || account.lastUserAgent}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {accessTrace && (
                <span className="px-2 py-0.5 rounded-full bg-[#EEF2FF] text-[#3730A3] font-bold">
                  {accessTrace.hitCount.toLocaleString()} hits
                </span>
              )}
              {accessTrace && accessTrace.alertCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#991B1B] font-extrabold">
                  <AlertTriangle className="w-3 h-3" />
                  เตือน {accessTrace.alertCount}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Modal View Switch & Clear Controls */}
        <div className="px-4 sm:px-5 pt-3 pb-2 flex items-center justify-between gap-2 flex-wrap bg-[#FFFDF9]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setViewTab("timeline")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border-2 cursor-pointer flex items-center gap-1.5 ${
                viewTab === "timeline"
                  ? "bg-[#B185DB] text-white border-[#8E5CC5] shadow-[0_2px_0_#8E5CC5]"
                  : "bg-white text-[#5B328A] border-[#E7DCF0]"
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              ไทม์ไลน์กิจกรรม ({timelineEntries.length})
              {loadingLogs && timelineEntries.length > 0 && (
                <span className="text-[10px] font-semibold opacity-80">กำลังอัปเดต...</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setViewTab("summary")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border-2 cursor-pointer flex items-center gap-1.5 ${
                viewTab === "summary"
                  ? "bg-[#FF8FAB] text-white border-[#FF5D8F] shadow-[0_2px_0_#FF5D8F]"
                  : "bg-white text-[#9D2B54] border-[#FFD6E8]"
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              ทริป & รายการที่ทำ ({userTrips.length + userPlaces.length})
            </button>
          </div>

          {viewTab === "timeline" && timelineEntries.length > 0 && !confirmClearMode && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmClearMode("30d")}
                className="px-2.5 py-1 rounded-full bg-[#FFF3B0]/70 border border-[#FFD166] text-[#7A5400] text-[11px] font-bold cursor-pointer"
              >
                ล้างเก่ากว่า 30 วัน
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearMode("all")}
                className="px-2.5 py-1 rounded-full bg-[#FFE3EC] border border-[#FF8FAB] text-[#9D2B54] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                เคลียร์ Logs คนนี้
              </button>
            </div>
          )}
        </div>

        {/* Confirm Clear Banner */}
        {confirmClearMode && (
          <div className="mx-4 sm:mx-5 mb-2 p-3 rounded-2xl bg-[#FFF0F5] border-2 border-[#FF8FAB] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#9D2B54]">
              {confirmClearMode === "all"
                ? `ยืนยันล้างประวัติกิจกรรมทั้งหมดของ ${account.displayName} ใช่ไหม?`
                : `ยืนยันล้างประวัติที่เก่ากว่า 30 วันของ ${account.displayName} ใช่ไหม?`}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={clearing}
                onClick={handleConfirmClear}
                className="px-3 py-1 rounded-full bg-[#FF5D8F] text-white font-extrabold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1"
              >
                {clearing && <Loader2 className="w-3 h-3 animate-spin" />}
                ยืนยันล้าง
              </button>
              <button
                type="button"
                data-ui-sound="cancel"
                disabled={clearing}
                onClick={() => setConfirmClearMode(null)}
                className="cartoon-btn px-3 py-1 rounded-full bg-white border border-[#E5D4FF] text-[#6E5A78] font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
            </div>
          </div>
        )}

        {clearNotice && (
          <div className="mx-4 sm:mx-5 mb-2 px-3 py-2 rounded-2xl bg-[#E8FFF2] border border-[#6EE7B7] text-[#166534] text-xs font-bold flex items-center justify-between">
            <span>✅ {clearNotice}</span>
            <button
              type="button"
              data-ui-sound="close"
              onClick={() => setClearNotice(null)}
              className="text-[#166534] font-bold cursor-pointer"
            >
              ปิด
            </button>
          </div>
        )}

        {/* Scrollable Modal Body */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 pb-5 space-y-3"
        >
          {viewTab === "timeline" ? (
            <>
              <div className="space-y-2 sticky top-0 bg-[#FFFDF9] pt-1 pb-2 z-10 border-b border-[#F3E6F6]">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#9A85A8] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => {
                      setSearchText(e.target.value);
                      setVisibleCount(40);
                    }}
                    placeholder="ค้นหากิจกรรม, IP หรือ URL (เช่น /api/state, 192.168...)..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-full bg-white border-2 border-[#EDE2FF] text-xs focus:outline-none focus:border-[#B185DB]"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ACTIVITY_FILTER_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setFilterGroup(opt.key);
                        setVisibleCount(40);
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                        filterGroup === opt.key
                          ? "bg-[#EDE2FF] text-[#5B328A] border-[#B185DB]"
                          : "bg-white text-[#7D6B88] border-[#EFE3F7]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {loadingLogs && timelineEntries.length === 0 ? (
                <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs font-bold text-[#7D6B88]">
                  <Loader2 className="w-6 h-6 animate-spin text-[#B185DB]" />
                  <span>กำลังโหลดประวัติกิจกรรม...</span>
                </div>
              ) : filteredTimeline.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <TravelBearMascot className="w-16 h-16 mx-auto" />
                  <p className="text-xs font-bold text-[#7D6B88]">
                    {timelineEntries.length === 0
                      ? "ไม่มีประวัติกิจกรรมในตาราง Logs (สามารถดูข้อมูลทริปและสถานที่ได้ที่แท็บ 'ทริป & รายการที่ทำ')"
                      : "ไม่พบประวัติกิจกรรมในหมวดหมู่นี้"}
                  </p>
                </div>
              ) : (
                <div className="space-y-2 [contain:content]">
                  {filteredTimeline.slice(0, visibleCount).map((entry) => {
                    const badge = getLogBadge(entry.action);
                    const isBlockedStatus =
                      typeof entry.statusCode === "number" && entry.statusCode >= 400;
                    return (
                      <div
                        key={entry.id}
                        className={`p-3 rounded-2xl border-2 flex flex-col gap-1.5 text-xs ${
                          isBlockedStatus || entry.action === "security_alert"
                            ? "bg-[#FFF5F5] border-[#FECACA]"
                            : "bg-white border-[#F1E8F6]"
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-start sm:items-center gap-2 min-w-0">
                            <span
                              className={`px-2.5 py-0.5 rounded-full font-extrabold text-[11px] shrink-0 inline-flex items-center gap-1 ${badge.bg} ${badge.text}`}
                            >
                              <span>{badge.emoji}</span>
                              <span>{badge.label}</span>
                            </span>
                            <span className="text-[#4A3B52] font-semibold break-words">
                              {entry.detail}
                            </span>
                          </div>
                          <span className="text-[11px] text-[#9A85A8] shrink-0">
                            {formatAdminTimestamp(entry.createdAt)}
                          </span>
                        </div>
                        {(entry.ip || entry.url || entry.userAgent) && (
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] pl-0.5">
                            {entry.ip && (
                              <span className="px-2 py-0.5 rounded-full bg-[#EFF7FF] border border-[#CBE7FF] text-[#075985] font-mono font-bold">
                                IP: {entry.ip}
                              </span>
                            )}
                            {entry.url && (
                              <span
                                className="px-2 py-0.5 rounded-full bg-[#F8F5FF] border border-[#E7DCF0] text-[#5B328A] font-mono font-bold max-w-[320px] truncate"
                                title={entry.url}
                              >
                                {entry.method ? `${entry.method} ` : ""}
                                {entry.url}
                              </span>
                            )}
                            {typeof entry.statusCode === "number" && entry.statusCode > 0 && (
                              <span
                                className={`px-2 py-0.5 rounded-full font-mono font-extrabold ${
                                  isBlockedStatus
                                    ? "bg-[#FEE2E2] text-[#991B1B]"
                                    : "bg-[#E8FFF2] text-[#166534]"
                                }`}
                              >
                                HTTP {entry.statusCode}
                              </span>
                            )}
                            {entry.userAgent && (
                              <span
                                className="text-[#8E7C99] truncate max-w-[260px]"
                                title={entry.userAgent}
                              >
                                {entry.userAgent}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {visibleCount < filteredTimeline.length && (
                    <div ref={sentinelRef} className="pt-2 pb-1 flex justify-center">
                      <button
                        type="button"
                        onClick={() =>
                          setVisibleCount((prev) =>
                            Math.min(prev + 50, filteredTimeline.length)
                          )
                        }
                        className="cartoon-btn px-4 py-1.5 rounded-full bg-[#F5EEFF] hover:bg-[#EDE2FF] border border-[#D8B4FE] text-[11px] font-bold text-[#5B328A] cursor-pointer"
                      >
                        แสดงเพิ่ม (+{Math.min(50, filteredTimeline.length - visibleCount)} รายการ)
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4 pt-1">
              {/* Trips Section */}
              <div className="space-y-2">
                <h3 className="text-xs font-extrabold text-[#5B328A] flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5" />
                  ทริปที่เป็นสมาชิก ({userTrips.length})
                </h3>
                {userTrips.length === 0 ? (
                  <p className="text-xs text-[#9A85A8] px-3 py-2 bg-white rounded-xl border border-[#F1E8F6]">
                    ยังไม่ได้เข้าร่วมทริปใด
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {userTrips.map(({ trip, role }) => {
                      const roleMeta = TRIP_ROLE_LABEL[role];
                      return (
                        <div
                          key={trip.id}
                          className="p-2.5 rounded-2xl bg-white border-2 border-[#D6EEFF] flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-[#4A3B52] truncate">
                              {trip.title}
                            </p>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-[#7D6B88]">
                              <Calendar className="w-3 h-3 shrink-0" />
                              <span>
                                {trip.startDate} → {trip.endDate}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${roleMeta.cls}`}
                            >
                              {roleMeta.label}
                            </span>
                            <Link
                              href={`/?tripId=${trip.id}`}
                              className="p-1.5 rounded-full bg-[#EFF7FF] text-[#075985] border border-[#BAE6FD]"
                              title="เปิดดูทริป"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Places Section */}
              <div className="space-y-2">
                <h3 className="text-xs font-extrabold text-[#166534] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  สถานที่ที่คนนี้ปักหมุดไว้ ({userPlaces.length})
                </h3>
                {userPlaces.length === 0 ? (
                  <p className="text-xs text-[#9A85A8] px-3 py-2 bg-white rounded-xl border border-[#F1E8F6]">
                    ยังไม่เคยปักหมุดสถานที่
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {userPlaces.map((place) => {
                      const cat = PLACE_CATEGORIES[place.category];
                      const thumb = !failedThumbIds[place.id] ? getPlacePhotoSrc(place) : "";
                      return (
                        <div
                          key={place.id}
                          className="p-2.5 rounded-2xl bg-white border-2 border-[#E6F9EE] flex items-center gap-2.5"
                        >
                          <div className="relative w-10 h-10 shrink-0">
                            <div
                              style={{ backgroundColor: cat.bgHex, borderColor: cat.borderHex }}
                              className="w-10 h-10 rounded-xl border-2 flex items-center justify-center text-base overflow-hidden"
                            >
                              {thumb ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={thumb}
                                  alt={safeDecodeText(place.name)}
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setFailedThumbIds((prev) => ({
                                      ...prev,
                                      [place.id]: true,
                                    }))
                                  }
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <PlaceIcon value={place.customEmoji} category={place.category} className="w-5 h-5" />
                              )}
                            </div>
                            <span
                              style={{ borderColor: cat.borderHex }}
                              className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-white border flex items-center justify-center shadow-xs"
                            >
                              <PlaceIcon value={place.customEmoji} category={place.category} className="w-3 h-3" />
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-extrabold text-[#4A3B52] truncate">
                              {safeDecodeText(place.name)}
                            </p>
                            <p className="text-[10px] text-[#7D6B88] truncate">
                              {tripNameById.get(place.tripId) || "ทริป"} • {place.provinceName}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Expenses Section */}
              <div className="space-y-2">
                <h3 className="text-xs font-extrabold text-[#9A3412] flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5" />
                  บิลและค่าใช้จ่ายที่เกี่ยวข้อง ({userExpenses.length})
                </h3>
                {userExpenses.length === 0 ? (
                  <p className="text-xs text-[#9A85A8] px-3 py-2 bg-white rounded-xl border border-[#F1E8F6]">
                    ไม่มีรายการบิลที่เกี่ยวข้อง
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {userExpenses.slice(0, 20).map((exp) => {
                      const isPayer = exp.paidBy === account.id;
                      const isSettled = (exp.settledBy || []).includes(account.id);
                      return (
                        <div
                          key={exp.id}
                          className="p-2.5 rounded-2xl bg-white border border-[#FED7AA] flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-extrabold text-[#4A3B52] truncate">
                              {exp.title}
                            </p>
                            <p className="text-[10px] text-[#7D6B88] truncate">
                              {tripNameById.get(exp.tripId) || "ทริป"} •{" "}
                              {isPayer
                                ? "เป็นคนจ่ายบิล"
                                : isSettled
                                ? "จ่ายส่วนแบ่งแล้ว"
                                : "ค้างจ่ายส่วนแบ่ง"}
                            </p>
                          </div>
                          <span className="font-extrabold text-[#9A3412] shrink-0">
                            {exp.amount.toLocaleString()} {exp.currency}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-2.5 bg-[#FFF9F4] border-t border-[#F3E6F6] flex items-center justify-between text-[11px] text-[#8E7C99]">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#B185DB]" />
            จำกัดเก็บสูงสุด {maxPerUser.toLocaleString()} รายการ / บัญชีอัตโนมัติ
          </span>
        </div>
      </div>
    </div>
  );
}

export default React.memo(UserActivityModal);
