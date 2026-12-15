"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Compass,
  ExternalLink,
  Globe,
  Link2,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  Wallet,
} from "lucide-react";
import BrownDoorLogoutButton from "@/components/auth/BrownDoorLogoutButton";
import UserActivityModal from "@/components/admin/UserActivityModal";
import ThemedIcon from "@/components/ui/ThemedIcon";
import ThemeSwitchButton from "@/components/ui/ThemeSwitchButton";
import { CloudMascot, PlaneMascot, TravelBearMascot } from "@/components/cartoon/Mascots";
import {
  ACTIVITY_FILTER_OPTIONS,
  MAX_ACTIVITY_LOGS_PER_USER,
  formatAdminTimestamp,
  getLogBadge,
  type ActivityFilterGroup,
} from "@/lib/constants/activity-log";
import {
  isUserTripMember,
  useTripAppStore,
} from "@/lib/store/trip-store";
import {
  getTripTimelineStatus,
  isTripActiveOrRecent,
} from "@/lib/utils/trip-dates";
import type { ActivityLog, RegisteredUser, UserAccessTrace } from "@/types/trip";

interface DatabaseStorageStats {
  usedBytes: number;
  totalUsedBytes?: number;
  limitBytes: number;
  perDbLimitBytes?: number;
  paidLimitBytes?: number;
  diskFreeBytes?: number;
  databases?: Array<{ name: string; bytes: number }>;
  breakdown?: {
    appStateBytes: number;
    activityLogBytes?: number;
    activityLogCount?: number;
    mediaBytes: number;
    mediaCount: number;
    staticBytes: number;
    staticCount: number;
  };
}

interface HealthStatus {
  ok: boolean;
  revision: number;
  updatedAt: string | null;
  database: string;
  storage?: DatabaseStorageStats;
  driveConfigured?: boolean;
  photoCount?: number;
  activityLogCount?: number;
}

function formatBytes(bytes: number, decimal = false): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const base = decimal ? 1000 : 1024;
  const kUnit = decimal ? "kB" : "KB";
  if (bytes < base) return `${bytes} B`;
  if (bytes < base * base) return `${(bytes / base).toFixed(2)} ${kUnit}`;
  if (bytes < base * base * base) return `${(bytes / (base * base)).toFixed(2)} MB`;
  return `${(bytes / (base * base * base)).toFixed(2)} GB`;
}

type AccountFilter = "all" | "active" | "suspended" | "admin";
type AdminTab = "accounts" | "trips" | "logs";

export default function AdminPage() {
  const router = useRouter();
  const store = useTripAppStore();

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>("accounts");
  const [accountFilter, setAccountFilter] = useState<AccountFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmDeleteTripId, setConfirmDeleteTripId] = useState<string | null>(null);
  const [selectedAccountEmail, setSelectedAccountEmail] = useState<string | null>(null);
  const [logFilterGroup, setLogFilterGroup] = useState<ActivityFilterGroup>("all");
  const [logSearchQuery, setLogSearchQuery] = useState("");
  const [serverLogs, setServerLogs] = useState<ActivityLog[]>([]);
  const [accessTraces, setAccessTraces] = useState<UserAccessTrace[]>([]);
  const [userLogCounts, setUserLogCounts] = useState<Record<string, number>>({});
  const [totalLogCount, setTotalLogCount] = useState<number | null>(null);
  const [maxLogsPerUser, setMaxLogsPerUser] = useState<number>(MAX_ACTIVITY_LOGS_PER_USER);
  const [confirmClearSystemMode, setConfirmClearSystemMode] = useState<
    "7d" | "30d" | "all" | "anon" | null
  >(null);
  const [clearingSystemLogs, setClearingSystemLogs] = useState(false);
  const [clearSystemNotice, setClearSystemNotice] = useState<string | null>(null);
  const userLogsCacheRef = useRef<
    Map<string, { logs: ActivityLog[]; fetchedAt: number; maxPerUser: number }>
  >(new Map());

  const {
    fetchActivityLogs,
    clearActivityLogs,
    refreshRemoteState,
    setUserAccountStatus,
  } = store;

  const loadHealth = useCallback(async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as HealthStatus;
          setHealth(data);
          return;
        }
      } catch {
        // Retry once after short delay
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
    setHealth((prev) =>
      prev?.ok ? prev : { ok: false, revision: 0, updatedAt: null, database: "unknown" }
    );
  }, []);

  const loadActivityLogsSummary = useCallback(async () => {
    try {
      const res = await fetchActivityLogs({ limit: 300 });
      setServerLogs(res.logs || []);
      setAccessTraces(res.accessTraces || []);
      setUserLogCounts(res.userCounts || {});
      setTotalLogCount(typeof res.totalCount === "number" ? res.totalCount : 0);
      if (res.maxPerUser) setMaxLogsPerUser(res.maxPerUser);
    } catch {
      // Keep fallback local state if offline
    }
  }, [fetchActivityLogs]);

  useEffect(() => {
    if (store.ready && !store.currentUser && !store.isSigningOut) {
      router.replace("/login?next=/admin");
    }
  }, [store.ready, store.currentUser, store.isSigningOut, router]);

  useEffect(() => {
    if (!store.ready || !store.isAdmin) return;
    let active = true;
    (async () => {
      await Promise.all([loadHealth(), loadActivityLogsSummary()]);
      if (!active) return;
    })();
    return () => {
      active = false;
    };
  }, [store.ready, store.isAdmin, loadHealth, loadActivityLogsSummary]);

  const handleRefreshAll = async () => {
    setRefreshing(true);
    userLogsCacheRef.current.clear();
    try {
      await Promise.all([
        refreshRemoteState(),
        loadHealth(),
        loadActivityLogsSummary(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const handleFetchUserLogsForModal = useCallback(
    async (email: string) => {
      const key = email.trim().toLowerCase();
      const cached = userLogsCacheRef.current.get(key);
      if (cached && Date.now() - cached.fetchedAt < 30_000) {
        return {
          logs: cached.logs,
          userCounts: {},
          totalCount: cached.logs.length,
          maxPerUser: cached.maxPerUser,
        };
      }
      const res = await fetchActivityLogs({
        email: key,
        limit: maxLogsPerUser,
        lite: true,
      });
      userLogsCacheRef.current.set(key, {
        logs: res.logs || [],
        fetchedAt: Date.now(),
        maxPerUser: res.maxPerUser || maxLogsPerUser,
      });
      return res;
    },
    [fetchActivityLogs, maxLogsPerUser]
  );

  const handleClearUserLogsForModal = useCallback(
    async (email: string, olderThanDays?: number) => {
      userLogsCacheRef.current.delete(email.trim().toLowerCase());
      const res = await clearActivityLogs({
        mode: "user",
        email,
        olderThanDays,
      });
      await Promise.all([loadActivityLogsSummary(), loadHealth()]);
      return res;
    },
    [clearActivityLogs, loadActivityLogsSummary, loadHealth]
  );

  const handleConfirmClearSystemLogs = async () => {
    if (!confirmClearSystemMode) return;
    setClearingSystemLogs(true);
    setClearSystemNotice(null);
    try {
      const payload =
        confirmClearSystemMode === "all"
          ? ({ mode: "all" } as const)
          : confirmClearSystemMode === "anon"
          ? ({ mode: "anon" } as const)
          : ({
              mode: "older_than",
              olderThanDays: confirmClearSystemMode === "7d" ? 7 : 30,
            } as const);
      const res = await clearActivityLogs(payload);
      userLogsCacheRef.current.clear();
      setConfirmClearSystemMode(null);
      await Promise.all([loadActivityLogsSummary(), loadHealth()]);
      setClearSystemNotice(`ล้างบันทึกกิจกรรมออกไปแล้ว ${res.deletedCount ?? 0} รายการ`);
    } catch (err) {
      setClearSystemNotice(
        err instanceof Error ? err.message : "ล้างบันทึกกิจกรรมไม่สำเร็จ"
      );
    } finally {
      setClearingSystemLogs(false);
    }
  };

  const accounts: RegisteredUser[] = useMemo(() => {
    const map = new Map<string, RegisteredUser>();
    for (const u of store.db.users || []) {
      map.set(u.email.toLowerCase(), u);
    }
    for (const m of store.db.members || []) {
      const key = m.profile.email.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          ...m.profile,
          role: "user",
          status: "active",
          firstSeenAt: m.joinedAt,
          lastLoginAt: m.joinedAt,
          loginCount: 1,
        });
      }
    }
    return [...map.values()].sort((a, b) =>
      (b.lastLoginAt || "").localeCompare(a.lastLoginAt || "")
    );
  }, [store.db.users, store.db.members]);

  const traceByActorKey = useMemo(() => {
    const map = new Map<string, UserAccessTrace>();
    for (const t of accessTraces) {
      if (t.actorKey) map.set(t.actorKey.toLowerCase(), t);
      if (t.actorEmail) map.set(t.actorEmail.toLowerCase(), t);
    }
    return map;
  }, [accessTraces]);

  const anonTraces = useMemo(
    () => accessTraces.filter((t) => t.actorKey.startsWith("anon:")),
    [accessTraces]
  );

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((u) => {
      if (accountFilter === "active" && u.status !== "active") return false;
      if (accountFilter === "suspended" && u.status !== "suspended") return false;
      if (accountFilter === "admin" && u.role !== "admin") return false;
      const tr = traceByActorKey.get(u.email.toLowerCase());
      if (
        q &&
        !u.displayName.toLowerCase().includes(q) &&
        !u.email.toLowerCase().includes(q) &&
        !(tr?.lastIp || u.lastIp || "").toLowerCase().includes(q) &&
        !(tr?.lastUrl || u.lastUrl || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [accounts, accountFilter, searchQuery, traceByActorKey]);

  const stats = useMemo(() => {
    const activeAccounts = accounts.filter((u) => u.status === "active").length;
    const suspendedAccounts = accounts.filter((u) => u.status === "suspended").length;
    const adminAccounts = accounts.filter((u) => u.role === "admin").length;
    const activeTrips = store.db.trips.filter((t) =>
      isTripActiveOrRecent(t, store.todayUtcMs)
    ).length;
    const archivedTrips = store.db.trips.length - activeTrips;
    const pendingRequests = store.db.requests.filter(
      (r) => r.status === "pending"
    ).length;
    const pendingInvites = store.db.invites.filter(
      (i) => i.status === "pending"
    ).length;
    const thPlaces = store.db.places.filter((p) => p.countryCode === "TH").length;
    const jpPlaces = store.db.places.filter((p) => p.countryCode === "JP").length;
    const otherPlaces = store.db.places.length - thPlaces - jpPlaces;

    return {
      totalAccounts: accounts.length,
      activeAccounts,
      suspendedAccounts,
      adminAccounts,
      totalTrips: store.db.trips.length,
      activeTrips,
      archivedTrips,
      pendingRequests,
      pendingInvites,
      totalPlaces: store.db.places.length,
      thPlaces,
      jpPlaces,
      otherPlaces,
      totalExpenses: store.db.expenses.length,
      totalPacking: store.db.packingItems.length,
    };
  }, [accounts, store.db, store.todayUtcMs]);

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

  if (!store.isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="cartoon-card max-w-md w-full p-6 text-center space-y-4 bg-white/95">
          <div className="w-16 h-16 mx-auto rounded-full bg-[#FFE3EC] border-2 border-[#FF8FAB] flex items-center justify-center text-[#9D2B54]">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-extrabold text-[#4A3B52]">
              สำหรับผู้ดูแลระบบเท่านั้น
            </h1>
            <p className="text-xs text-[#7D6B88]">{store.currentUser.email}</p>
          </div>
          <Link
            href="/"
            className="cartoon-btn inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#D6EEFF] text-[#075985] border-2 border-[#7CC6FE] text-xs font-bold"
          >
            <ArrowLeft className="w-4 h-4" />
            กลับหน้า Trip
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col pb-2">
      <header className="sticky top-0 z-40 bg-[#FFF9F0]/96 border-b-2 border-[#F5D0E2] shadow-sm">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2 sm:py-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
          <div className="order-3 md:order-1 w-full md:w-auto flex items-center gap-2 pt-2 md:pt-0 border-t md:border-t-0 border-white/[0.08]">
            <Link
              href="/"
              className="cartoon-btn px-3 py-1.5 rounded-full bg-white border-2 border-[#BCE0FD] text-xs sm:text-sm font-bold text-[#075985] flex items-center gap-1.5"
            >
              <Compass className="w-4 h-4" />
              หน้า Trip
            </Link>
            <Link
              href="/profile"
              className="cartoon-btn px-3 py-1.5 rounded-full bg-[#EDE2FF] text-[#5B328A] border-2 border-[#B185DB] text-xs font-bold flex items-center gap-1"
            >
              <ThemedIcon name="nav-profile" className="w-4 h-4 object-contain shrink-0" />
              Profile
            </Link>
          </div>

          <div className="order-1 md:order-2 flex items-center gap-1.5 shrink-0">
            <PlaneMascot className="w-8 h-8 sm:w-9 sm:h-9" />
            <ThemedIcon name="nav-admin" className="w-5 h-5 sm:w-6 sm:h-6 object-contain shrink-0" />
            <span className="font-extrabold text-sm sm:text-lg text-[#4A3B52]">
              Puffy<span className="text-[#B185DB]">Admin</span>
            </span>
            <span className="hidden sm:inline px-2 py-0.5 rounded-full bg-[#FFE3EC] text-[#9D2B54] border border-[#FF8FAB]/50 text-[10px] font-extrabold">
              v1.0.0
            </span>
          </div>

          <div className="order-2 md:order-3 ml-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ThemeSwitchButton />
            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={refreshing}
              title="รีเฟรช"
              className="cartoon-btn px-2.5 sm:px-3 py-1.5 rounded-full bg-[#FFF3B0] text-[#7A5400] border-2 border-[#FFD166] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">รีเฟรช</span>
            </button>

            <BrownDoorLogoutButton
              onSignOut={async () => {
                await store.signOut();
                router.replace("/login");
              }}
            />
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-5 space-y-5">
        {/* Top Admin & System Status Grid */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* System & Database Health */}
          <div className="cartoon-card p-4 bg-white/95 space-y-2.5 border-[#BCE0FD]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-2xl bg-[#D6EEFF] flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icons/admin-db.gif" alt="" className="w-6 h-6 object-contain" />
                </span>
                <div>
                  <p className="text-xs font-bold text-[#7D6B88]">สถานะระบบ</p>
                  <p className="text-sm font-extrabold text-[#4A3B52]">
                    {health?.database === "cloudflare-d1"
                      ? "Cloudflare D1"
                      : health?.database || "กำลังตรวจสอบ..."}
                  </p>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
                  health?.ok
                    ? "bg-[#D8F8E8] text-[#166534]"
                    : "bg-[#FFE3EC] text-[#9D2B54]"
                }`}
              >
                {health?.ok ? "Online" : "Checking"}
              </span>
            </div>
            <div className="text-[11px] text-[#7D6B88] flex items-center justify-between pt-1 border-t border-[#F1E8F6]">
              <span>Revision: #{health?.revision ?? "-"}</span>
              <span>อัปเดต: {formatAdminTimestamp(health?.updatedAt)}</span>
            </div>
            <div className="text-[11px] flex items-center justify-between gap-2 pt-1 border-t border-[#F1E8F6]">
              <span
                className={`px-2 py-0.5 rounded-full font-bold ${
                  health?.driveConfigured
                    ? "bg-[#D8F8E8] text-[#166534]"
                    : "bg-[#FFF3B0] text-[#92400E]"
                }`}
              >
                {health?.driveConfigured
                  ? "Drive Photo: พร้อมใช้งาน"
                  : "Drive Photo: รอตั้งค่า GOOGLE_CLIENT_SECRET"}
              </span>
              <span className="font-bold text-[#5C4B66]">
                รูปทริป {health?.photoCount ?? 0} รูป
              </span>
            </div>
          </div>

          {/* Accounts Summary */}
          <div className="cartoon-card p-4 bg-white/95 space-y-2.5 border-[#FFD6E8]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-2xl bg-[#FFE3EC] flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icons/admin-users.gif" alt="" className="w-6 h-6 object-contain" />
                </span>
                <div>
                  <p className="text-xs font-bold text-[#7D6B88]">บัญชีทั้งหมด</p>
                  <p className="text-2xl font-extrabold text-[#4A3B52]">
                    {stats.totalAccounts}
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#EDE2FF] text-[#5B328A] text-[11px] font-extrabold">
                Admin {stats.adminAccounts}
              </span>
            </div>
            <div className="text-[11px] flex items-center gap-3 pt-1 border-t border-[#F1E8F6]">
              <span className="text-[#166534] font-bold">
                ใช้งานปกติ {stats.activeAccounts}
              </span>
              <span className="text-[#9D2B54] font-bold">
                ถูกระงับ {stats.suspendedAccounts}
              </span>
            </div>
          </div>

          {/* Trips & Requests Status */}
          <div className="cartoon-card p-4 bg-white/95 space-y-2.5 border-[#FFD166]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-2xl bg-[#FFF3B0] flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icons/nav-trip.gif" alt="" className="w-6 h-6 object-contain" />
                </span>
                <div>
                  <p className="text-xs font-bold text-[#7D6B88]">ทริปทั้งหมด</p>
                  <p className="text-2xl font-extrabold text-[#4A3B52]">
                    {stats.totalTrips}
                  </p>
                </div>
              </div>
              {stats.pendingRequests > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-[#FFE3EC] text-[#9D2B54] text-[11px] font-extrabold">
                  รออนุมัติ {stats.pendingRequests}
                </span>
              )}
            </div>
            <div className="text-[11px] flex items-center gap-3 pt-1 border-t border-[#F1E8F6]">
              <span className="text-[#075985] font-bold">
                หน้าหลัก {stats.activeTrips}
              </span>
              <span className="text-[#5B328A] font-bold">
                ประวัติ {stats.archivedTrips}
              </span>
              <span className="text-[#7D6B88]">คำเชิญรอ {stats.pendingInvites}</span>
            </div>
          </div>

          {/* Places & Data Status */}
          <div className="cartoon-card p-4 bg-white/95 space-y-2.5 border-[#B185DB]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-2xl bg-[#EDE2FF] flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icons/pin-pending.gif" alt="" className="w-6 h-6 object-contain" />
                </span>
                <div>
                  <p className="text-xs font-bold text-[#7D6B88]">สถานที่ & รายการ</p>
                  <p className="text-2xl font-extrabold text-[#4A3B52]">
                    {stats.totalPlaces}
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#D8F8E8] text-[#166534] text-[11px] font-extrabold flex items-center gap-1">
                <Wallet className="w-3 h-3" />
                {stats.totalExpenses}
              </span>
            </div>
            <div className="text-[11px] text-[#7D6B88] flex items-center gap-2.5 pt-1 border-t border-[#F1E8F6]">
              <span>ไทย {stats.thPlaces}</span>
              <span>ญี่ปุ่น {stats.jpPlaces}</span>
              <span>อื่นๆ {stats.otherPlaces}</span>
              <span>กระเป๋า {stats.totalPacking}</span>
            </div>
          </div>
        </section>

        {/* Database Capacity Meter */}
        {health?.storage && (() => {
          const st = health.storage;
          const isD1 = health.database === "cloudflare-d1";
          const displayUsed = st.totalUsedBytes ?? st.usedBytes;
          const effectiveLimit = st.limitBytes;
          const usedPct =
            effectiveLimit > 0
              ? Math.min(100, (displayUsed / effectiveLimit) * 100)
              : 0;
          const remainingBytes = Math.max(0, effectiveLimit - displayUsed);
          const barClass =
            usedPct >= 85
              ? "from-[#FF5D8F] to-[#E11D48]"
              : usedPct >= 60
                ? "from-[#FBBF24] to-[#F59E0B]"
                : "from-[#7CC6FE] via-[#6EE7B7] to-[#34D399]";

          return (
            <section className="cartoon-card p-4 sm:p-5 bg-white/95 border-[#BCE0FD] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-2xl bg-[#EEF7FF] border border-[#BCE0FD] flex items-center justify-center shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/icons/admin-db.gif" alt="" className="w-6 h-6 object-contain" />
                  </span>
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold text-[#4A3B52]">
                      {isD1
                        ? "Total Storage ฐานข้อมูล (Cloudflare D1 Free)"
                        : "ความจุฐานข้อมูล (Docker Volume / Local)"}
                    </h2>
                    <p className="text-xs sm:text-sm font-bold text-[#075985]">
                      ใช้ไป {formatBytes(displayUsed, isD1)} / ทั้งหมด{" "}
                      {formatBytes(effectiveLimit, isD1)} ({usedPct.toFixed(2)}%) • คงเหลือ{" "}
                      {formatBytes(remainingBytes, isD1)}
                    </p>
                  </div>
                </div>

                {isD1 && (
                  <div className="px-3 py-1.5 rounded-full bg-[#F4FAFF] border border-[#BCE0FD] text-[11px] font-bold text-[#075985]">
                    puffytrip-db: {formatBytes(st.usedBytes, true)}
                    {st.perDbLimitBytes ? ` / ${formatBytes(st.perDbLimitBytes, true)} ต่อ DB` : ""}
                  </div>
                )}
              </div>

              <div className="h-3.5 rounded-full bg-[#F1F5F9] border border-[#CBD5E1] overflow-hidden">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${barClass} transition-all duration-300`}
                  style={{ width: `${Math.max(usedPct > 0 ? 1.5 : 0, usedPct)}%` }}
                />
              </div>

              {st.databases && st.databases.length > 0 && (
                <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                  {st.databases.map((dbItem) => (
                    <span
                      key={dbItem.name}
                      className={`px-2.5 py-1 rounded-full border ${
                        dbItem.name === "puffytrip-db"
                          ? "bg-[#E0F2FE] border-[#7CC6FE] text-[#075985]"
                          : "bg-[#F8FAFC] border-[#CBD5E1] text-[#475569]"
                      }`}
                    >
                      🗄️ {dbItem.name}: {formatBytes(dbItem.bytes, isD1)}
                    </span>
                  ))}
                </div>
              )}

              {st.breakdown && (
                <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                  <span className="px-2.5 py-1 rounded-full bg-[#FFF7FB] border border-[#FFD6E8] text-[#9D2B54]">
                    🗂️ ข้อมูลทริป & บัญชี: {formatBytes(st.breakdown.appStateBytes, isD1)}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-[#FFF3B0]/60 border border-[#FFD166] text-[#7A4E00]">
                    🖼️ รูปภาพอัปโหลด ({st.breakdown.mediaCount} ไฟล์):{" "}
                    {formatBytes(st.breakdown.mediaBytes, isD1)}
                  </span>
                  {st.breakdown.staticCount > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-[#EEF7FF] border border-[#BCE0FD] text-[#075985]">
                      🗺️ ไฟล์แผนที่ & เว็บ ({st.breakdown.staticCount} ไฟล์):{" "}
                      {formatBytes(st.breakdown.staticBytes, isD1)}
                    </span>
                  )}
                  {typeof st.breakdown.activityLogCount === "number" && (
                    <span className="px-2.5 py-1 rounded-full bg-[#F5EEFF] border border-[#DDD6FE] text-[#5B328A]">
                      📜 บันทึกกิจกรรม ({st.breakdown.activityLogCount.toLocaleString()} แถว):{" "}
                      {formatBytes(st.breakdown.activityLogBytes || 0, isD1)}
                    </span>
                  )}
                  {typeof st.diskFreeBytes === "number" && st.diskFreeBytes > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-[#DCFCE7] border border-[#86EFAC] text-[#15803D]">
                      💾 พื้นที่ว่างดิสก์เครื่อง: {formatBytes(st.diskFreeBytes, false)}
                    </span>
                  )}
                </div>
              )}
            </section>
          );
        })()}

        {/* Auth & Runtime Status Strip */}
        <section className="cartoon-card px-4 py-3 bg-white/90 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="px-2.5 py-1 rounded-full bg-[#D8F8E8] text-[#166534] font-bold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Google OAuth Only
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[#FFF9F0] border border-[#FFD6E8] text-[#4A3B52] font-bold">
              ผู้ดูแลระบบ: {store.currentUser.email}
            </span>
          </div>
          <span className="text-[11px] text-[#7D6B88]">
            Client ID: {store.googleClientId ? "Configured" : "Not configured"}
          </span>
        </section>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("accounts")}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-extrabold border-2 transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === "accounts"
                ? "bg-[#FF8FAB] text-white border-[#FF5D8F] shadow-[0_3px_0_#FF5D8F]"
                : "bg-white text-[#4A3B52] border-[#FFD6E8]"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/admin-users.gif" alt="" className="w-4 h-4 object-contain shrink-0" />
            บัญชีในระบบ ({accounts.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("trips")}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-extrabold border-2 transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === "trips"
                ? "bg-[#7CC6FE] text-white border-[#38BDF8] shadow-[0_3px_0_#38BDF8]"
                : "bg-white text-[#4A3B52] border-[#BCE0FD]"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/nav-trip.gif" alt="" className="w-4 h-4 object-contain shrink-0" />
            ทริปทั้งหมด ({store.db.trips.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("logs")}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-extrabold border-2 transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === "logs"
                ? "bg-[#B185DB] text-white border-[#8E5CC5] shadow-[0_3px_0_#8E5CC5]"
                : "bg-white text-[#4A3B52] border-[#EDE2FF]"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/admin-logs.gif" alt="" className="w-4 h-4 object-contain shrink-0" />
            บันทึกกิจกรรม ({totalLogCount ?? serverLogs.length})
          </button>
        </div>

        {/* Tab 1: Accounts */}
        {activeTab === "accounts" && (
          <section className="cartoon-card p-4 sm:p-5 bg-white/95 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-4 h-4 text-[#9A85A8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ค้นหาชื่อ, อีเมล, IP หรือ URL..."
                  className="w-full pl-9 pr-3 py-2 rounded-full bg-[#FFF9F0] border-2 border-[#FFD6E8] text-xs sm:text-sm focus:outline-none focus:border-[#FF8FAB]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: "all", label: "ทั้งหมด" },
                    { key: "active", label: "ใช้งานปกติ" },
                    { key: "suspended", label: "ถูกระงับ" },
                    { key: "admin", label: "Admin" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setAccountFilter(item.key)}
                    className={`px-3 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                      accountFilter === item.key
                        ? "bg-[#EDE2FF] text-[#5B328A] border-[#B185DB]"
                        : "bg-white text-[#7D6B88] border-[#E7DCF0]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredAccounts.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <TravelBearMascot className="w-16 h-16 mx-auto" />
                <p className="text-sm font-bold text-[#7D6B88]">
                  ยังไม่มีบัญชีที่ตรงกับเงื่อนไข
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredAccounts.map((acc) => {
                  const joinedTrips = store.db.trips.filter((t) => {
                    const tripMembers = store.db.members.filter(
                      (m) => m.tripId === t.id
                    );
                    return isUserTripMember(t, tripMembers, acc);
                  }).length;
                  const pinnedPlaces = store.db.places.filter(
                    (p) =>
                      p.addedBy.id === acc.id ||
                      p.addedBy.email.toLowerCase() === acc.email.toLowerCase()
                  ).length;
                  const isSelf =
                    acc.email.toLowerCase() ===
                    store.currentUser!.email.toLowerCase();
                  const accEmailLower = acc.email.toLowerCase();
                  const logCountForUser =
                    totalLogCount !== null
                      ? userLogCounts[accEmailLower] || 0
                      : (store.db.activityLogs || []).filter(
                          (l) => l.actorEmail.toLowerCase() === accEmailLower
                        ).length;

                  return (
                    <div
                      key={acc.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedAccountEmail(accEmailLower)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedAccountEmail(accEmailLower);
                        }
                      }}
                      className={`p-3.5 rounded-2xl border-2 flex flex-col gap-3 cursor-pointer transition hover:border-[#B185DB] hover:shadow-[0_4px_0_#E7DCF0] text-left ${
                        acc.status === "suspended"
                          ? "bg-[#FFF5F7] border-[#FF8FAB]"
                          : "bg-[#FFFDF9] border-[#EFE3F7]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={acc.avatarUrl}
                            alt={acc.displayName}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-full border-2 border-[#FFD6E8] shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-sm font-extrabold text-[#4A3B52] truncate">
                                {acc.displayName}
                              </p>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                  acc.role === "admin"
                                    ? "bg-[#EDE2FF] text-[#5B328A] border border-[#B185DB]"
                                    : "bg-[#D6EEFF] text-[#075985]"
                                }`}
                              >
                                {acc.role === "admin" ? "Admin" : "User"}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                  acc.status === "active"
                                    ? "bg-[#D8F8E8] text-[#166534]"
                                    : "bg-[#FFE3EC] text-[#9D2B54]"
                                }`}
                              >
                                {acc.status === "active" ? "ใช้งานปกติ" : "ถูกระงับ"}
                              </span>
                            </div>
                            <p className="text-xs text-[#7D6B88] truncate">
                              {acc.email}
                            </p>
                          </div>
                        </div>

                        {!isSelf && acc.role !== "admin" && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              store.setUserAccountStatus(
                                acc.id,
                                acc.status === "active" ? "suspended" : "active"
                              );
                            }}
                            className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer border ${
                              acc.status === "active"
                                ? "bg-[#FFE3EC] text-[#9D2B54] border-[#FF8FAB]"
                                : "bg-[#D8F8E8] text-[#166534] border-[#6EE7B7]"
                            }`}
                          >
                            {acc.status === "active" ? (
                              <>
                                <Ban className="w-3 h-3" />
                                ระงับ
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-3 h-3" />
                                เปิดใช้งาน
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center bg-white rounded-xl p-2 border border-[#F1E8F6]">
                        <div>
                          <p className="text-[10px] text-[#7D6B88]">ทริป</p>
                          <p className="text-xs font-extrabold text-[#4A3B52]">
                            {joinedTrips}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[#7D6B88]">สถานที่</p>
                          <p className="text-xs font-extrabold text-[#4A3B52]">
                            {pinnedPlaces}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[#7D6B88]">เข้าสู่ระบบ</p>
                          <p className="text-xs font-extrabold text-[#4A3B52]">
                            {acc.loginCount} ครั้ง
                          </p>
                        </div>
                      </div>

                      {(() => {
                        const trace = traceByActorKey.get(accEmailLower);
                        const ipText = trace?.lastIp || acc.lastIp;
                        const urlText = trace?.lastUrl || acc.lastUrl;
                        if (!ipText && !urlText) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] bg-[#F8FBFF] border border-[#DCEEFF] rounded-xl px-2.5 py-1.5">
                            {ipText && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#D6EEFF] text-[#075985] font-mono font-extrabold">
                                <Globe className="w-2.5 h-2.5" />
                                {ipText}
                              </span>
                            )}
                            {urlText && (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#CBE7FF] text-[#1E3A8A] font-mono font-bold max-w-[230px] truncate"
                                title={urlText}
                              >
                                <Link2 className="w-2.5 h-2.5 shrink-0" />
                                {trace?.lastMethod ? `${trace.lastMethod} ` : ""}
                                {urlText}
                              </span>
                            )}
                            {trace && trace.alertCount > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#991B1B] font-extrabold ml-auto">
                                <AlertTriangle className="w-2.5 h-2.5" />
                                เตือน {trace.alertCount}
                              </span>
                            )}
                          </div>
                        );
                      })()}

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7D6B88]">
                        <span>เริ่ม: {formatAdminTimestamp(acc.firstSeenAt)}</span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F5EEFF] text-[#5B328A] border border-[#DDD6FE] font-extrabold">
                          <Activity className="w-3 h-3" />
                          ดูกิจกรรม ({logCountForUser.toLocaleString()} / {maxLogsPerUser.toLocaleString()})
                        </span>
                        <span>ล่าสุด: {formatAdminTimestamp(acc.lastLoginAt)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Tab 2: Trips */}
        {activeTab === "trips" && (
          <section className="cartoon-card p-4 sm:p-5 bg-white/95 space-y-3">
            {store.db.trips.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <CloudMascot className="w-20 h-14 mx-auto" />
                <p className="text-sm font-bold text-[#7D6B88]">
                  ยังไม่มีทริปในระบบ
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {store.db.trips.map((trip) => {
                  const status = getTripTimelineStatus(trip, store.todayUtcMs);
                  const tripMembers = store.db.members.filter(
                    (m) => m.tripId === trip.id
                  );
                  const owner =
                    accounts.find((u) => u.id === trip.ownerId) ||
                    tripMembers.find((m) => m.role === "owner")?.profile;
                  const tripPlaces = store.db.places.filter(
                    (p) => p.tripId === trip.id
                  ).length;
                  const tripRequests = store.db.requests.filter(
                    (r) => r.tripId === trip.id && r.status === "pending"
                  ).length;

                  return (
                    <div
                      key={trip.id}
                      className="p-4 rounded-2xl bg-[#FFFDF9] border-2 border-[#BCE0FD] space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-base font-extrabold text-[#4A3B52] truncate">
                            {trip.title}
                          </h3>
                          <p className="text-xs text-[#7D6B88] truncate">
                            เจ้าของ: {owner?.displayName || trip.ownerId} ({owner?.email || "-"})
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                            status.kind === "archived"
                              ? "bg-[#EDE2FF] text-[#5B328A]"
                              : status.kind === "ongoing"
                              ? "bg-[#D8F8E8] text-[#166534]"
                              : status.kind === "recent"
                              ? "bg-[#FFF3B0] text-[#7A5400]"
                              : "bg-[#D6EEFF] text-[#075985]"
                          }`}
                        >
                          {status.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B5A78]">
                        <span>
                          {trip.startDate} → {trip.endDate}
                        </span>
                        <span>•</span>
                        <span>สมาชิก {tripMembers.length}</span>
                        <span>•</span>
                        <span>สถานที่ {tripPlaces}</span>
                        {tripRequests > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FFE3EC] text-[#9D2B54] text-[10px] font-bold">
                            รออนุมัติ {tripRequests}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-[#F1E8F6]">
                        <Link
                          href={`/?tripId=${trip.id}`}
                          className="px-3 py-1 rounded-full bg-[#D6EEFF] text-[#075985] text-xs font-bold inline-flex items-center gap-1"
                        >
                          เปิดดูทริป
                          <ExternalLink className="w-3 h-3" />
                        </Link>

                        {confirmDeleteTripId === trip.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                store.deleteTripAsAdmin(trip.id);
                                setConfirmDeleteTripId(null);
                              }}
                              className="px-3 py-1 rounded-full bg-[#FF5D8F] text-white text-xs font-bold cursor-pointer"
                            >
                              ยืนยันลบ
                            </button>
                            <button
                              type="button"
                              data-ui-sound="cancel"
                              onClick={() => setConfirmDeleteTripId(null)}
                              className="cartoon-btn px-2.5 py-1 rounded-full bg-[#FFF9FC] hover:bg-[#F8EDFF] border border-[#E5D4FF] text-[#6E5A78] text-xs font-bold cursor-pointer"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTripId(trip.id)}
                            className="px-2.5 py-1 rounded-full bg-[#FFE3EC] text-[#9D2B54] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            ลบทริป
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Tab 3: Activity Logs */}
        {activeTab === "logs" && (
          <section className="cartoon-card p-4 sm:p-5 bg-white/95 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#F1E8F6]">
              <p className="text-xs font-bold text-[#5B328A]">
                📜 เก็บประวัติกิจกรรมสูงสุด{" "}
                <span className="font-extrabold text-[#9D2B54]">
                  {maxLogsPerUser.toLocaleString()} รายการ / บัญชี
                </span>{" "}
                อัตโนมัติ (ทั้งหมดในระบบ {(totalLogCount ?? serverLogs.length).toLocaleString()} รายการ)
              </p>

              {!confirmClearSystemMode && (totalLogCount ?? serverLogs.length) > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {anonTraces.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setConfirmClearSystemMode("anon")}
                      className="px-2.5 py-1 rounded-full bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-[11px] font-bold cursor-pointer"
                    >
                      ล้างรอยผู้บุกรุก
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirmClearSystemMode("30d")}
                    className="px-2.5 py-1 rounded-full bg-[#FFF3B0]/70 border border-[#FFD166] text-[#7A5400] text-[11px] font-bold cursor-pointer"
                  >
                    ล้างเก่ากว่า 30 วัน
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearSystemMode("7d")}
                    className="px-2.5 py-1 rounded-full bg-[#FFEDD5] border border-[#FDBA74] text-[#9A3412] text-[11px] font-bold cursor-pointer"
                  >
                    ล้างเก่ากว่า 7 วัน
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearSystemMode("all")}
                    className="px-2.5 py-1 rounded-full bg-[#FFE3EC] border border-[#FF8FAB] text-[#9D2B54] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    ล้าง Logs ทั้งระบบ
                  </button>
                </div>
              )}
            </div>

            {confirmClearSystemMode && (
              <div className="p-3 rounded-2xl bg-[#FFF0F5] border-2 border-[#FF8FAB] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#9D2B54]">
                  {confirmClearSystemMode === "all"
                    ? "⚠️ ยืนยันล้างบันทึกกิจกรรมทั้งหมดในระบบ (ทุกบัญชี) ใช่ไหม?"
                    : confirmClearSystemMode === "anon"
                    ? "ยืนยันล้างประวัติ IP ที่ยังไม่ล็อกอิน/เตือนบุกรุกทั้งหมด ใช่ไหม?"
                    : confirmClearSystemMode === "7d"
                    ? "ยืนยันล้างบันทึกกิจกรรมที่เก่ากว่า 7 วันทั้งระบบ ใช่ไหม?"
                    : "ยืนยันล้างบันทึกกิจกรรมที่เก่ากว่า 30 วันทั้งระบบ ใช่ไหม?"}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={clearingSystemLogs}
                    onClick={handleConfirmClearSystemLogs}
                    className="px-3 py-1 rounded-full bg-[#FF5D8F] text-white font-extrabold cursor-pointer disabled:opacity-60"
                  >
                    {clearingSystemLogs ? "กำลังล้าง..." : "ยืนยันล้าง"}
                  </button>
                  <button
                    type="button"
                    data-ui-sound="cancel"
                    disabled={clearingSystemLogs}
                    onClick={() => setConfirmClearSystemMode(null)}
                    className="cartoon-btn px-3 py-1 rounded-full bg-white border border-[#E5D4FF] text-[#6E5A78] font-bold cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                </div>
              </div>
            )}

            {clearSystemNotice && (
              <div className="px-3 py-2 rounded-2xl bg-[#E8FFF2] border border-[#6EE7B7] text-[#166534] text-xs font-bold flex items-center justify-between">
                <span>✅ {clearSystemNotice}</span>
                <button
                  type="button"
                  data-ui-sound="close"
                  onClick={() => setClearSystemNotice(null)}
                  className="font-bold cursor-pointer"
                >
                  ปิด
                </button>
              </div>
            )}

            {anonTraces.length > 0 && (
              <div className="p-3 rounded-2xl bg-[#FFF5F5] border-2 border-[#FCA5A5] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-[#991B1B] inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    ตรวจพบการยิงเข้าถึงโดยยังไม่ล็อกอิน / ถูกบล็อก ({anonTraces.length} IP)
                  </p>
                  <span className="text-[11px] text-[#B91C1C]">
                    กดที่ IP เพื่อดูประวัติ URL ทั้งหมด
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {anonTraces.slice(0, 12).map((t) => (
                    <button
                      key={t.actorKey}
                      type="button"
                      onClick={() => setSelectedAccountEmail(t.actorKey.toLowerCase())}
                      className="px-2.5 py-1 rounded-full bg-white border border-[#FCA5A5] text-[11px] font-mono font-bold text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer inline-flex items-center gap-1.5"
                      title={`${t.lastMethod} ${t.lastUrl} (${t.lastUserAgent})`}
                    >
                      <span>🚨 {t.lastIp}</span>
                      <span className="text-[#7F1D1D] font-sans font-semibold">
                        ({t.hitCount} hits • {t.lastUrl})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[200px] max-w-md">
                <Search className="w-4 h-4 text-[#9A85A8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={logSearchQuery}
                  onChange={(e) => setLogSearchQuery(e.target.value)}
                  placeholder="ค้นหาชื่อ, อีเมล, IP, URL หรือรายละเอียดกิจกรรม..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-full bg-[#FFF9F0] border-2 border-[#EDE2FF] text-xs sm:text-sm focus:outline-none focus:border-[#B185DB]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {ACTIVITY_FILTER_OPTIONS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setLogFilterGroup(item.key)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                      logFilterGroup === item.key
                        ? "bg-[#EDE2FF] text-[#5B328A] border-[#B185DB]"
                        : "bg-white text-[#7D6B88] border-[#E7DCF0]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const q = logSearchQuery.trim().toLowerCase();
              const baseLogs =
                totalLogCount !== null ? serverLogs : store.db.activityLogs || [];
              const filteredLogs = baseLogs.filter((log) => {
                const badge = getLogBadge(log.action);
                if (logFilterGroup !== "all" && badge.group !== logFilterGroup) {
                  return false;
                }
                if (
                  q &&
                  !log.actorName.toLowerCase().includes(q) &&
                  !log.actorEmail.toLowerCase().includes(q) &&
                  !log.detail.toLowerCase().includes(q) &&
                  !(log.ip || "").toLowerCase().includes(q) &&
                  !(log.url || "").toLowerCase().includes(q) &&
                  !(log.userAgent || "").toLowerCase().includes(q)
                ) {
                  return false;
                }
                return true;
              });

              if (filteredLogs.length === 0) {
                return (
                  <p className="py-8 text-center text-sm font-bold text-[#7D6B88]">
                    ยังไม่มีบันทึกกิจกรรมที่ตรงกับเงื่อนไข
                  </p>
                );
              }

              return (
                <div className="space-y-2">
                  {filteredLogs.slice(0, 150).map((log) => {
                    const badge = getLogBadge(log.action);
                    const isBlocked =
                      (typeof log.statusCode === "number" && log.statusCode >= 400) ||
                      log.action === "security_alert";
                    return (
                      <div
                        key={log.id}
                        className={`p-3 rounded-2xl border flex flex-col gap-1.5 text-xs ${
                          isBlocked
                            ? "bg-[#FFF5F5] border-[#FCA5A5]"
                            : "bg-[#FFFDF9] border-[#EFE3F7]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span
                              className={`px-2.5 py-0.5 rounded-full font-extrabold text-[11px] inline-flex items-center gap-1 ${badge.bg} ${badge.text}`}
                            >
                              <span>{badge.emoji}</span>
                              <span>{badge.label}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedAccountEmail(log.actorEmail.toLowerCase())
                              }
                              className="font-extrabold text-[#5B328A] hover:underline cursor-pointer"
                              title={`ดูกิจกรรมทั้งหมดของ ${log.actorEmail}`}
                            >
                              {log.actorName || log.actorEmail}
                            </button>
                            <span className="text-[#7D6B88] break-words">
                              {log.detail}
                            </span>
                          </div>
                          <span className="text-[11px] text-[#9A85A8]">
                            {formatAdminTimestamp(log.createdAt)}
                          </span>
                        </div>
                        {(log.ip || log.url || log.userAgent) && (
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                            {log.ip && (
                              <span className="px-2 py-0.5 rounded-full bg-[#EFF7FF] border border-[#CBE7FF] text-[#075985] font-mono font-bold">
                                IP: {log.ip}
                              </span>
                            )}
                            {log.url && (
                              <span
                                className="px-2 py-0.5 rounded-full bg-white border border-[#E7DCF0] text-[#5B328A] font-mono font-bold max-w-[340px] truncate"
                                title={log.url}
                              >
                                {log.method ? `${log.method} ` : ""}
                                {log.url}
                              </span>
                            )}
                            {typeof log.statusCode === "number" && log.statusCode > 0 && (
                              <span
                                className={`px-2 py-0.5 rounded-full font-mono font-extrabold ${
                                  isBlocked
                                    ? "bg-[#FEE2E2] text-[#991B1B]"
                                    : "bg-[#E8FFF2] text-[#166534]"
                                }`}
                              >
                                HTTP {log.statusCode}
                              </span>
                            )}
                            {log.userAgent && (
                              <span
                                className="text-[#8E7C99] truncate max-w-[260px]"
                                title={log.userAgent}
                              >
                                {log.userAgent}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </section>
        )}
      </main>

      {selectedAccountEmail && (() => {
        const selectedTrace = traceByActorKey.get(selectedAccountEmail) || null;
        const matchedAccount =
          accounts.find((a) => a.email.toLowerCase() === selectedAccountEmail) ||
          ({
            id: selectedAccountEmail,
            email: selectedAccountEmail,
            displayName: selectedTrace?.actorName || selectedAccountEmail,
            avatarUrl: "",
            role: "user",
            status: "active",
            firstSeenAt: selectedTrace?.updatedAt || "",
            lastLoginAt: selectedTrace?.updatedAt || "",
            loginCount: 0,
            lastIp: selectedTrace?.lastIp,
            lastUrl: selectedTrace?.lastUrl,
            lastMethod: selectedTrace?.lastMethod,
            lastSeenAt: selectedTrace?.updatedAt,
            lastUserAgent: selectedTrace?.lastUserAgent,
          } satisfies RegisteredUser);

        const initialModalLogs = serverLogs.filter(
          (l) => l.actorEmail.trim().toLowerCase() === selectedAccountEmail
        );

        return (
          <UserActivityModal
            key={matchedAccount.email.toLowerCase()}
            account={matchedAccount}
            accessTrace={selectedTrace}
            initialLogs={initialModalLogs}
            db={store.db}
            isSelf={
              matchedAccount.email.toLowerCase() ===
              store.currentUser!.email.toLowerCase()
            }
            onToggleAccountStatus={setUserAccountStatus}
            onFetchUserLogs={handleFetchUserLogsForModal}
            onClearUserLogs={handleClearUserLogsForModal}
            onClose={() => setSelectedAccountEmail(null)}
          />
        );
      })()}
    </div>
  );
}
