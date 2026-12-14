"use client";

import React, { useEffect, useRef, useState } from "react";
import { Bell, BellOff, BellRing, CheckCheck, X } from "lucide-react";
import type {
  TripNotificationItem,
  TripNotificationKind,
  TripToastItem,
} from "@/lib/hooks/useTripNotifications";

function getKindBadge(kind: TripNotificationKind): {
  emoji: string;
  bg: string;
  border: string;
} {
  switch (kind) {
    case "bill_unpaid":
    case "bill_new":
      return { emoji: "💸", bg: "bg-[#FFE3EC]", border: "border-[#FF8FAB]" };
    case "bill_settled":
      return { emoji: "✅", bg: "bg-[#DCFCE7]", border: "border-[#86EFAC]" };
    case "request_pending":
    case "request_approved":
      return { emoji: "🙋", bg: "bg-[#EDE2FF]", border: "border-[#B185DB]" };
    case "place_added":
      return { emoji: "📍", bg: "bg-[#E0F2FE]", border: "border-[#7CC6FE]" };
    case "trip_reminder":
    default:
      return { emoji: "✈️", bg: "bg-[#FFF3B0]", border: "border-[#FFD166]" };
  }
}

export function NotificationBell({
  notifications,
  unreadCount,
  browserSupported,
  browserPermission,
  browserAlertsEnabled,
  onToggleBrowserAlerts,
  onMarkAllRead,
  onSelectNotification,
}: {
  notifications: TripNotificationItem[];
  unreadCount: number;
  browserSupported: boolean;
  browserPermission: NotificationPermission;
  browserAlertsEnabled: boolean;
  onToggleBrowserAlerts: () => void;
  onMarkAllRead: () => void;
  onSelectNotification: (item: TripNotificationItem) => void;
}) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  return (
    <div ref={panelRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="การแจ้งเตือน"
        className={`cartoon-btn relative p-2 rounded-full border-2 cursor-pointer transition ${
          unreadCount > 0
            ? "bg-[#FFE3EC] text-[#9D2B54] border-[#FF8FAB] shadow-[0_3px_0_#FF8FAB]"
            : "bg-white text-[#6E5A78] border-[#E8D5E5] hover:border-[#FFB5CC]"
        }`}
      >
        <Bell className={`w-4 h-4 ${unreadCount > 0 ? "animate-bounce" : ""}`} />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF477E] text-white border-2 border-white text-[10px] font-extrabold flex items-center justify-center">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-3xl bg-white border-2 border-[#FF8FAB] shadow-[0_12px_30px_rgba(74,59,82,0.18)] p-3 z-50 space-y-2.5 animate-pop-in">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#F5E6F0]">
            <div>
              <p className="text-sm font-extrabold text-[#4A3B52] flex items-center gap-1.5">
                🔔 การแจ้งเตือน
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#FFE3EC] text-[#D6336C] text-[10px] font-extrabold">
                    {unreadCount} ใหม่
                  </span>
                )}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="px-2.5 py-1 rounded-full bg-[#F5EEFF] hover:bg-[#EDE2FF] text-[#5B328A] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                อ่านทั้งหมด
              </button>
            )}
          </div>

          {/* Browser Notification permission toggle */}
          {browserSupported && (
            <div className="px-2.5 py-2 rounded-2xl bg-[#F4FAFF] border border-[#BCE0FD] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-extrabold text-[#075985]">
                  แจ้งเตือนบนเบราว์เซอร์ / Windows
                </p>
                <p className="text-[10px] text-[#6E5A78] truncate">
                  {browserPermission === "denied"
                    ? "ถูกบล็อกอยู่ — กรุณาอนุญาตที่ไอคอนกุญแจมุมบนซ้าย"
                    : browserPermission === "granted"
                    ? browserAlertsEnabled
                      ? "เปิดใช้งานอยู่ ✓ เด้งเตือนบิลและคำขออัตโนมัติ"
                      : "ปิดเสียงเด้งเบราว์เซอร์ชั่วคราว"
                    : "กดเปิดเพื่อให้เบราว์เซอร์เด้งแจ้งเตือนได้"}
                </p>
              </div>
              {browserPermission !== "denied" && (
                <button
                  type="button"
                  onClick={onToggleBrowserAlerts}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border shrink-0 flex items-center gap-1 cursor-pointer ${
                    browserPermission === "granted" && browserAlertsEnabled
                      ? "bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]"
                      : "bg-[#7CC6FE] border-[#4A90E2] text-white"
                  }`}
                >
                  {browserPermission === "granted" && browserAlertsEnabled ? (
                    <>
                      <BellRing className="w-3 h-3" /> เปิดอยู่
                    </>
                  ) : (
                    <>
                      <BellOff className="w-3 h-3" /> เปิดเตือน
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {/* List */}
          <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
            {notifications.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#8C7A96]">
                ยังไม่มีแจ้งเตือนใหม่ ✨ ทริปเรียบร้อยดีทุกอย่าง!
              </div>
            ) : (
              notifications.map((item) => {
                const badge = getKindBadge(item.kind);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectNotification(item);
                      setOpen(false);
                    }}
                    className={`w-full text-left p-2.5 rounded-2xl border flex items-start gap-2.5 cursor-pointer transition ${
                      item.isRead
                        ? "bg-white border-[#F0E2EC] hover:bg-[#FFF9FC]"
                        : "bg-[#FFF4F9] border-[#FFB5CC] hover:bg-[#FFE9F3]"
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-xl border ${badge.bg} ${badge.border} flex items-center justify-center text-sm shrink-0`}
                    >
                      {badge.emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-1.5">
                        <p className="text-xs font-extrabold text-[#4A3B52] leading-snug">
                          {item.title}
                        </p>
                        {!item.isRead && (
                          <span className="w-2 h-2 rounded-full bg-[#FF477E] shrink-0 mt-1" />
                        )}
                      </div>
                      <p className="text-[11px] text-[#6E5A78] mt-0.5 line-clamp-2">
                        {item.body}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function NotificationToastStack({
  toasts,
  onDismiss,
  onAction,
}: {
  toasts: TripToastItem[];
  onDismiss: (id: string) => void;
  onAction: (toast: TripToastItem) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-16 right-3 sm:right-6 z-50 flex flex-col gap-2 w-[calc(100vw-24px)] max-w-sm pointer-events-none">
      {toasts.map((toast) => {
        const badge = getKindBadge(toast.kind);
        return (
          <div
            key={toast.id}
            className="pointer-events-auto cartoon-card bg-white/98 border-2 border-[#FF8FAB] shadow-[0_8px_20px_rgba(74,59,82,0.18)] p-3 flex items-start gap-2.5 animate-pop-in"
          >
            <button
              type="button"
              onClick={() => {
                onAction(toast);
                onDismiss(toast.id);
              }}
              className="flex items-start gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
            >
              <span
                className={`w-8 h-8 rounded-xl border ${badge.bg} ${badge.border} flex items-center justify-center text-sm shrink-0`}
              >
                {badge.emoji}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#4A3B52]">
                  {toast.title}
                </p>
                <p className="text-[11px] text-[#6E5A78] mt-0.5">{toast.body}</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="p-1 rounded-full text-[#8C7A96] hover:bg-[#FFE3EC] hover:text-[#9D2B54] cursor-pointer"
              aria-label="ปิดการแจ้งเตือน"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
