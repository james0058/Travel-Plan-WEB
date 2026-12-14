"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type SharedTripDatabase } from "@/lib/store/seed-demo";
import { isUserTripMember, isUserTripOwner } from "@/lib/store/trip-store";
import { getExpenseMemberShare, isExpenseMemberSettled } from "@/lib/utils/expense-math";
import type { UserProfile } from "@/types/trip";

export type TripNotificationKind =
  | "bill_unpaid"
  | "bill_new"
  | "bill_settled"
  | "request_pending"
  | "request_approved"
  | "place_added"
  | "trip_reminder";

export interface TripNotificationItem {
  id: string;
  kind: TripNotificationKind;
  title: string;
  body: string;
  createdAt: string;
  tripId: string;
  expenseId?: string;
  placeId?: string;
  isRead: boolean;
}

export interface TripToastItem {
  id: string;
  kind: TripNotificationKind;
  title: string;
  body: string;
  tripId: string;
  expenseId?: string;
  placeId?: string;
}

const MS_PER_DAY = 86_400_000;

function parseYmdUtcMs(ymd: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function detectDevicePlatform(): string {
  if (typeof navigator === "undefined") return "unknown";
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    return "ios";
  }
  if (/Android/i.test(ua)) return "android";
  if (/Windows/i.test(ua)) return "windows";
  if (/Mac/i.test(ua)) return "macos";
  return "web";
}

function fireBrowserNotification(item: {
  id: string;
  title: string;
  body: string;
}) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.ready
        .then((reg) =>
          reg.showNotification(item.title, {
            body: item.body,
            icon: "/icon-192.png",
            badge: "/icon-192.png",
            tag: item.id,
            data: { url: "/" },
          })
        )
        .catch(() => {
          new Notification(item.title, {
            body: item.body,
            icon: "/icon-192.png",
            tag: item.id,
          });
        });
      return;
    }
    new Notification(item.title, {
      body: item.body,
      icon: "/icon-192.png",
      tag: item.id,
    });
  } catch {
    // Ignore restricted Notification environments
  }
}

async function syncDevicePushSubscription({
  userId,
  userEmail,
  requestPermission,
}: {
  userId: string;
  userEmail: string;
  requestPermission: boolean;
}): Promise<{
  permission: NotificationPermission;
  subscribed: boolean;
  endpoint?: string;
}> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return { permission: "default", subscribed: false };
  }
  let perm = Notification.permission;
  if (requestPermission && perm === "default") {
    perm = await Notification.requestPermission();
  }
  if (perm !== "granted") {
    return { permission: perm, subscribed: false };
  }
  if (!("serviceWorker" in navigator)) {
    return { permission: perm, subscribed: false };
  }
  try {
    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    const reg = await navigator.serviceWorker.ready;
    if (!("pushManager" in reg)) {
      return { permission: perm, subscribed: false };
    }
    const cfgRes = await fetch("/api/push/config", { cache: "no-store" });
    if (!cfgRes.ok) {
      return { permission: perm, subscribed: false };
    }
    const cfg = (await cfgRes.json()) as { enabled?: boolean; publicKey?: string };
    if (!cfg.enabled || !cfg.publicKey) {
      return { permission: perm, subscribed: false };
    }
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const appServerKey = urlBase64ToUint8Array(cfg.publicKey);
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey.buffer.slice(
          appServerKey.byteOffset,
          appServerKey.byteOffset + appServerKey.byteLength
        ) as ArrayBuffer,
      });
    }
    const subJson = sub.toJSON();
    if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
      return { permission: perm, subscribed: false };
    }
    await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endpoint: subJson.endpoint,
        keys: {
          p256dh: subJson.keys.p256dh,
          auth: subJson.keys.auth,
        },
        userId,
        userEmail,
        platform: detectDevicePlatform(),
      }),
    });
    return { permission: perm, subscribed: true, endpoint: subJson.endpoint };
  } catch {
    return { permission: perm, subscribed: false };
  }
}

export function useTripNotifications({
  ready,
  db,
  currentUser,
  todayUtcMs,
}: {
  ready: boolean;
  db: SharedTripDatabase;
  currentUser: UserProfile | null;
  todayUtcMs: number | null;
}) {
  const [readIds, setReadIds] = useState<string[]>([]);
  const [liveEvents, setLiveEvents] = useState<
    Omit<TripNotificationItem, "isRead">[]
  >([]);
  const [toasts, setToasts] = useState<TripToastItem[]>([]);
  const [browserPermission, setBrowserPermission] =
    useState<NotificationPermission>("default");
  const [browserSupported, setBrowserSupported] = useState(false);
  const [needsIosHomeScreenInstall, setNeedsIosHomeScreenInstall] =
    useState(false);
  const [browserAlertsEnabled, setBrowserAlertsEnabled] = useState<boolean>(true);
  const [promptDismissed, setPromptDismissed] = useState<boolean>(true);

  const prevDbRef = useRef<SharedTripDatabase | null>(null);
  const dismissedToastTimerMap = useRef<Map<string, number>>(new Map());
  const firedReminderIdsRef = useRef<Set<string>>(new Set());

  const userId = currentUser?.id || "";
  const userEmail = currentUser?.email || "";

  // Load persisted read IDs & browser/device push preferences after hydration
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        if ("serviceWorker" in navigator) {
          navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
        }
        const savedRead = window.localStorage.getItem(
          `puffytrip_read_notifs_${userId}`
        );
        if (savedRead) {
          const parsed = JSON.parse(savedRead);
          if (Array.isArray(parsed)) setReadIds(parsed.slice(-200));
        }
        const savedToggle = window.localStorage.getItem(
          `puffytrip_browser_notifs_${userId}`
        );
        const toggleOn = savedToggle !== "0";
        if (!toggleOn) setBrowserAlertsEnabled(false);

        const ua = navigator.userAgent || "";
        const isIos =
          /iPad|iPhone|iPod/.test(ua) ||
          (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
        const isStandalone =
          window.matchMedia("(display-mode: standalone)").matches ||
          Boolean((window.navigator as { standalone?: boolean }).standalone);
        const iosInstallNeeded =
          isIos && !isStandalone && !("Notification" in window);
        setNeedsIosHomeScreenInstall(iosInstallNeeded);

        const dismissed = window.localStorage.getItem(
          `puffytrip_notif_prompt_dismissed_${userId}`
        );
        setPromptDismissed(dismissed === "1");

        if ("Notification" in window) {
          setBrowserSupported(true);
          setBrowserPermission(Notification.permission);
          if (Notification.permission === "granted" && toggleOn) {
            void syncDevicePushSubscription({
              userId,
              userEmail,
              requestPermission: false,
            });
          }
        }
      } catch {
        // Ignore storage errors
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId, userEmail]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    const timer = dismissedToastTimerMap.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      dismissedToastTimerMap.current.delete(id);
    }
  }, []);

  const pushToast = useCallback(
    (toast: TripToastItem) => {
      setToasts((prev) => {
        if (prev.some((t) => t.id === toast.id)) return prev;
        return [toast, ...prev].slice(0, 4);
      });
      const existingTimer = dismissedToastTimerMap.current.get(toast.id);
      if (existingTimer) window.clearTimeout(existingTimer);
      const timer = window.setTimeout(() => {
        dismissToast(toast.id);
      }, 6000);
      dismissedToastTimerMap.current.set(toast.id, timer);
    },
    [dismissToast]
  );

  // Detect live changes when db updates from friends or polling
  useEffect(() => {
    if (!ready || !currentUser) return;
    const prev = prevDbRef.current;
    if (!prev) {
      prevDbRef.current = db;
      return;
    }
    if (prev === db) return;

    const myTripIds = new Set(
      db.trips
        .filter((t) => isUserTripMember(t, db.members, currentUser))
        .map((t) => t.id)
    );
    const manageableTripIds = new Set(
      db.trips
        .filter((t) => {
          const owner = isUserTripOwner(t, db.members, currentUser);
          const mem = db.members.find(
            (m) => m.tripId === t.id && m.userId === currentUser.id
          );
          return owner || mem?.role === "co_owner";
        })
        .map((t) => t.id)
    );

    const detected: Omit<TripNotificationItem, "isRead">[] = [];
    const nowIso = new Date().toISOString();

    // 1. New expenses or newly settled shares
    const prevExpenseMap = new Map(prev.expenses.map((e) => [e.id, e]));
    for (const exp of db.expenses) {
      if (!myTripIds.has(exp.tripId)) continue;
      const oldExp = prevExpenseMap.get(exp.id);
      const trip = db.trips.find((t) => t.id === exp.tripId);
      const payer = db.members.find((m) => m.userId === exp.paidBy)?.profile;

      if (!oldExp) {
        if (exp.paidBy !== currentUser.id) {
          const myShare = exp.splitAmong?.includes(currentUser.id)
            ? getExpenseMemberShare(exp, currentUser.id)
            : 0;
          detected.push({
            id: `evt_bill_new_${exp.id}`,
            kind: "bill_new",
            title: `💸 บิลใหม่: ${exp.title}`,
            body:
              myShare > 0
                ? `${payer?.displayName || "เพื่อน"} เพิ่มบิล (${trip?.title || "ทริป"}) • ส่วนของคุณ ${myShare.toFixed(2).replace(/\.00$/, "")} ${exp.currency}`
                : `${payer?.displayName || "เพื่อน"} เพิ่มบิล ${exp.amount.toLocaleString()} ${exp.currency}`,
            createdAt: exp.createdAt || nowIso,
            tripId: exp.tripId,
            expenseId: exp.id,
          });
        }
      } else {
        const oldSettled = new Set(oldExp.settledBy || []);
        for (const uid of exp.settledBy || []) {
          if (!oldSettled.has(uid) && uid !== currentUser.id && exp.paidBy === currentUser.id) {
            const mem = db.members.find((m) => m.userId === uid)?.profile;
            const share = getExpenseMemberShare(exp, uid);
            detected.push({
              id: `evt_bill_settled_${exp.id}_${uid}_${Date.now()}`,
              kind: "bill_settled",
              title: `✅ ${mem?.displayName || "เพื่อน"} กดจ่ายบิลแล้ว!`,
              body: `บิล "${exp.title}" ยอด ${share.toFixed(2).replace(/\.00$/, "")} ${exp.currency}`,
              createdAt: nowIso,
              tripId: exp.tripId,
              expenseId: exp.id,
            });
          }
        }
      }
    }

    // 2. Join requests added or my request approved
    const prevReqMap = new Map(prev.requests.map((r) => [r.id, r]));
    for (const req of db.requests) {
      const oldReq = prevReqMap.get(req.id);
      const trip = db.trips.find((t) => t.id === req.tripId);
      if (
        !oldReq &&
        req.status === "pending" &&
        manageableTripIds.has(req.tripId) &&
        req.userId !== currentUser.id
      ) {
        detected.push({
          id: `evt_req_new_${req.id}`,
          kind: "request_pending",
          title: `🙋 มีคำขอเข้าทริป "${trip?.title || "ทริป"}"`,
          body: `${req.profile.displayName} ส่งคำขอเข้าร่วมทริป`,
          createdAt: req.createdAt || nowIso,
          tripId: req.tripId,
        });
      }
      if (
        oldReq &&
        oldReq.status === "pending" &&
        req.status === "approved" &&
        req.userId === currentUser.id
      ) {
        detected.push({
          id: `evt_req_ok_${req.id}`,
          kind: "request_approved",
          title: `🎉 ได้รับอนุมัติเข้าทริปแล้ว!`,
          body: `ยินดีต้อนรับเข้าสู่ทริป "${trip?.title || "ทริป"}"`,
          createdAt: nowIso,
          tripId: req.tripId,
        });
      }
    }

    // 3. New places added by friends
    const prevPlaceIds = new Set(prev.places.map((p) => p.id));
    for (const pl of db.places) {
      if (!myTripIds.has(pl.tripId)) continue;
      if (!prevPlaceIds.has(pl.id) && pl.addedBy?.id !== currentUser.id) {
        const trip = db.trips.find((t) => t.id === pl.tripId);
        detected.push({
          id: `evt_place_${pl.id}`,
          kind: "place_added",
          title: `📍 สถานที่ใหม่: ${pl.name}`,
          body: `${pl.addedBy?.displayName || "เพื่อน"} ปักหมุดลงทริป "${trip?.title || "ทริป"}"`,
          createdAt: pl.createdAt || nowIso,
          tripId: pl.tripId,
          placeId: pl.id,
        });
      }
    }

    prevDbRef.current = db;
    if (detected.length > 0) {
      queueMicrotask(() => {
        setLiveEvents((cur) => [...detected, ...cur].slice(0, 25));
        for (const item of detected.slice(0, 3)) {
          pushToast(item);
          if (browserAlertsEnabled) {
            fireBrowserNotification(item);
          }
        }
      });
    }
  }, [browserAlertsEnabled, currentUser, db, pushToast, ready]);

  // Derived actionable + standing notifications
  const standingItems = useMemo<Omit<TripNotificationItem, "isRead">[]>(() => {
    if (!currentUser) return [];
    const items: Omit<TripNotificationItem, "isRead">[] = [];
    const myTrips = db.trips.filter((t) =>
      isUserTripMember(t, db.members, currentUser)
    );

    // A. Unpaid bills assigned to current user
    for (const exp of db.expenses) {
      const trip = myTrips.find((t) => t.id === exp.tripId);
      if (!trip) continue;
      if (!exp.splitAmong?.includes(currentUser.id)) continue;
      if (isExpenseMemberSettled(exp, currentUser.id)) continue;
      const share = getExpenseMemberShare(exp, currentUser.id);
      if (share <= 0) continue;
      const payer = db.members.find((m) => m.userId === exp.paidBy)?.profile;
      items.push({
        id: `unpaid_${exp.id}_${currentUser.id}`,
        kind: "bill_unpaid",
        title: `💳 ค้างจ่ายบิล: ${exp.title}`,
        body: `ยอด ${share.toFixed(2).replace(/\.00$/, "")} ${exp.currency} ให้ ${payer?.displayName || "เพื่อน"} (${trip.title})`,
        createdAt: exp.createdAt,
        tripId: trip.id,
        expenseId: exp.id,
      });
    }

    // B. Pending join requests for trips current user owns/co-owns
    for (const req of db.requests) {
      if (req.status !== "pending") continue;
      const trip = db.trips.find((t) => t.id === req.tripId);
      if (!trip) continue;
      const isOwner = isUserTripOwner(trip, db.members, currentUser);
      const mem = db.members.find(
        (m) => m.tripId === trip.id && m.userId === currentUser.id
      );
      if (!isOwner && mem?.role !== "co_owner") continue;
      items.push({
        id: `req_${req.id}`,
        kind: "request_pending",
        title: `🙋 ${req.profile.displayName} ขอเข้าทริป "${trip.title}"`,
        body: req.message || "รออนุมัติเข้าร่วมทริป",
        createdAt: req.createdAt,
        tripId: trip.id,
      });
    }

    // C. Upcoming trip reminders (within 7 days)
    if (todayUtcMs !== null) {
      for (const trip of myTrips) {
        const startMs = parseYmdUtcMs(trip.startDate);
        if (Number.isNaN(startMs)) continue;
        const diffDays = Math.round((startMs - todayUtcMs) / MS_PER_DAY);
        if (diffDays >= 0 && diffDays <= 7) {
          const id = `rem_${trip.id}_${diffDays}`;
          const label =
            diffDays === 0
              ? "✈️ วันนี้วันออกเดินทาง!"
              : diffDays === 1
              ? "✈️ พรุ่งนี้เดินทางแล้ว!"
              : `🗓️ อีก ${diffDays} วันจะออกเดินทาง!`;
          items.push({
            id,
            kind: "trip_reminder",
            title: `${label} • ${trip.title}`,
            body: `ช่วงวันที่ ${trip.startDate} → ${trip.endDate}`,
            createdAt: new Date(todayUtcMs).toISOString(),
            tripId: trip.id,
          });
        }
      }
    }

    return items;
  }, [currentUser, db.expenses, db.members, db.requests, db.trips, todayUtcMs]);

  // Fire subtle toast once per session for urgent reminder / unpaid bill when browser permission is granted
  useEffect(() => {
    if (!ready || !currentUser) return;
    const readSet = new Set(readIds);
    for (const item of standingItems) {
      if (
        item.kind === "trip_reminder" &&
        !readSet.has(item.id) &&
        !firedReminderIdsRef.current.has(item.id)
      ) {
        firedReminderIdsRef.current.add(item.id);
        if (browserAlertsEnabled && browserPermission === "granted") {
          fireBrowserNotification(item);
        }
      }
    }
  }, [browserAlertsEnabled, browserPermission, currentUser, readIds, ready, standingItems]);

  const notifications = useMemo<TripNotificationItem[]>(() => {
    const readSet = new Set(readIds);
    const merged = new Map<string, Omit<TripNotificationItem, "isRead">>();
    for (const item of [...liveEvents, ...standingItems]) {
      if (!merged.has(item.id)) merged.set(item.id, item);
    }
    return Array.from(merged.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 25)
      .map((item) => ({
        ...item,
        isRead: readSet.has(item.id),
      }));
  }, [liveEvents, readIds, standingItems]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const persistReadIds = useCallback(
    (next: string[]) => {
      const trimmed = next.slice(-200);
      setReadIds(trimmed);
      if (userId && typeof window !== "undefined") {
        try {
          window.localStorage.setItem(
            `puffytrip_read_notifs_${userId}`,
            JSON.stringify(trimmed)
          );
        } catch {
          // Ignore
        }
      }
    },
    [userId]
  );

  const markAsRead = useCallback(
    (id: string) => {
      if (readIds.includes(id)) return;
      persistReadIds([...readIds, id]);
    },
    [persistReadIds, readIds]
  );

  const markAllRead = useCallback(() => {
    const allIds = Array.from(
      new Set([...readIds, ...notifications.map((n) => n.id)])
    );
    persistReadIds(allIds);
  }, [notifications, persistReadIds, readIds]);

  const toggleBrowserAlerts = useCallback(async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const sendWelcomeOrTestPush = async (endpoint?: string) => {
      try {
        const res = await fetch("/api/push/test", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint, userId, userEmail }),
        });
        if (res.ok) {
          const data = (await res.json()) as { sent?: number };
          if (typeof data.sent === "number" && data.sent > 0) return;
        }
      } catch {
        // Fallback to local Service Worker / Notification
      }
      fireBrowserNotification({
        id: `welcome_${Date.now()}`,
        title: "🔔 เปิดแจ้งเตือนอุปกรณ์ PuffyTrip แล้ว!",
        body: "เมื่อเพื่อนเพิ่มบิล หารเงิน กดจ่าย หรือขอเข้าทริป จะแจ้งเตือนเข้าเครื่องทันทีเลย",
      });
    };

    if (Notification.permission === "default") {
      const result = await syncDevicePushSubscription({
        userId,
        userEmail,
        requestPermission: true,
      });
      setBrowserPermission(result.permission);
      if (result.permission === "granted") {
        setBrowserAlertsEnabled(true);
        setPromptDismissed(true);
        window.localStorage.setItem(`puffytrip_browser_notifs_${userId}`, "1");
        window.localStorage.setItem(
          `puffytrip_notif_prompt_dismissed_${userId}`,
          "1"
        );
        await sendWelcomeOrTestPush(result.endpoint);
      }
      return;
    }

    if (Notification.permission === "granted") {
      const next = !browserAlertsEnabled;
      setBrowserAlertsEnabled(next);
      window.localStorage.setItem(
        `puffytrip_browser_notifs_${userId}`,
        next ? "1" : "0"
      );
      if (next) {
        const result = await syncDevicePushSubscription({
          userId,
          userEmail,
          requestPermission: false,
        });
        await sendWelcomeOrTestPush(result.endpoint);
      } else if ("serviceWorker" in navigator) {
        try {
          const reg = await navigator.serviceWorker.ready;
          const sub = await reg.pushManager?.getSubscription();
          if (sub) {
            const endpoint = sub.endpoint;
            await sub.unsubscribe();
            await fetch("/api/push/subscribe", {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ endpoint }),
            });
          }
        } catch {
          // Ignore unsubscribe errors
        }
      }
    }
  }, [browserAlertsEnabled, userId, userEmail]);

  const dismissPermissionPrompt = useCallback(() => {
    setPromptDismissed(true);
    if (userId && typeof window !== "undefined") {
      try {
        window.localStorage.setItem(
          `puffytrip_notif_prompt_dismissed_${userId}`,
          "1"
        );
      } catch {
        // Ignore
      }
    }
  }, [userId]);

  const shouldShowPermissionPrompt = Boolean(
    ready &&
      currentUser &&
      !promptDismissed &&
      ((browserSupported && browserPermission === "default") ||
        needsIosHomeScreenInstall)
  );

  return {
    notifications,
    unreadCount,
    toasts,
    dismissToast,
    markAsRead,
    markAllRead,
    browserSupported,
    needsIosHomeScreenInstall,
    browserPermission,
    browserAlertsEnabled,
    toggleBrowserAlerts,
    shouldShowPermissionPrompt,
    dismissPermissionPrompt,
  };
}
