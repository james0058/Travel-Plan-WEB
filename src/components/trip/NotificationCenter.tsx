"use client";

import React, { useEffect, useRef, useState } from "react";
import { Bell, BellOff, BellRing, CheckCheck, Sparkles, X } from "lucide-react";
import { PlaneMascot, SparkleDecor } from "@/components/cartoon/Mascots";
import ThemedIcon from "@/components/ui/ThemedIcon";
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
  needsIosHomeScreenInstall = false,
  browserPermission,
  browserAlertsEnabled,
  onToggleBrowserAlerts,
  onMarkAllRead,
  onSelectNotification,
}: {
  notifications: TripNotificationItem[];
  unreadCount: number;
  browserSupported: boolean;
  needsIosHomeScreenInstall?: boolean;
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
        <ThemedIcon
          name="nav-bell"
          className={`w-5 h-5 object-contain ${unreadCount > 0 ? "animate-bounce" : ""}`}
        />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF477E] text-white border-2 border-white text-[10px] font-extrabold flex items-center justify-center">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-[138px] sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 w-auto sm:w-96 max-w-[calc(100vw-24px)] rounded-3xl bg-white border-2 border-[#FF8FAB] shadow-[0_12px_30px_rgba(74,59,82,0.2)] p-3 z-50 space-y-2.5 animate-pop-in">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#F5E6F0]">
            <div>
              <p className="text-sm font-extrabold text-[#4A3B52] flex items-center gap-1.5">
                <ThemedIcon name="nav-bell" className="w-5 h-5 object-contain shrink-0" />
                <span>การแจ้งเตือน</span>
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

          {/* Device / OS Push Notification permission toggle */}
          {needsIosHomeScreenInstall ? (
            <div className="px-3 py-2.5 rounded-2xl bg-[#FFF6FB] border border-[#FFB5CC] space-y-1">
              <p className="text-[11px] font-extrabold text-[#9D2B54]">
                📲 iPhone / iPad แจ้งเตือนระดับเครื่อง
              </p>
              <p className="text-[10px] text-[#6E5A78] leading-relaxed">
                กดปุ่ม <span className="font-bold text-[#9D2B54]">แชร์ (⬆️)</span>{" "}
                ด้านล่าง Safari แล้วเลือก{" "}
                <span className="font-bold text-[#9D2B54]">เพิ่มลงหน้าจอโฮม</span>{" "}
                จากนั้นเปิดผ่านไอคอนบนหน้าจอเพื่อรับแจ้งเตือนเข้าเครื่อง iOS ได้เลย!
              </p>
            </div>
          ) : (
            browserSupported && (
              <div className="px-2.5 py-2 rounded-2xl bg-[#F4FAFF] border border-[#BCE0FD] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold text-[#075985]">
                    แจ้งเตือนเข้าอุปกรณ์ (iOS / Android / Windows)
                  </p>
                  <p className="text-[10px] text-[#6E5A78] truncate">
                    {browserPermission === "denied"
                      ? "ถูกบล็อกอยู่ — กรุณาอนุญาตในการตั้งค่าการแจ้งเตือน"
                      : browserPermission === "granted"
                      ? browserAlertsEnabled
                        ? "เปิดใช้งานอยู่ ✓ เด้งเตือนเข้าเครื่องอัตโนมัติ"
                        : "ปิดการแจ้งเตือนเข้าเครื่องชั่วคราว"
                      : "กดเปิดเพื่อรับ Push แจ้งเตือนระดับอุปกรณ์"}
                  </p>
                </div>
                {browserPermission !== "denied" && (
                  <button
                    type="button"
                    data-ui-sound={
                      browserPermission === "granted" && browserAlertsEnabled
                        ? "tick-off"
                        : "tick-on"
                    }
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
            )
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
              data-ui-sound="cancel"
              onClick={() => onDismiss(toast.id)}
              className="cartoon-btn w-6 h-6 rounded-full bg-[#FFE3EC] text-[#9D2B54] hover:bg-[#FFD6E8] border border-[#FFB5CC] flex items-center justify-center cursor-pointer shrink-0"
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

export function NotificationPermissionModal({
  needsIosHomeScreenInstall = false,
  onAllow,
  onLater,
}: {
  needsIosHomeScreenInstall?: boolean;
  onAllow: () => void | Promise<void>;
  onLater: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-[#4A3B52]/35 flex items-center justify-center p-4">
      <div className="cartoon-card w-full max-w-sm bg-gradient-to-b from-[#FFF7FB] via-white to-[#F2FAFF] border-2 border-[#FF8FAB] shadow-[0_14px_32px_rgba(74,59,82,0.2)] p-5 sm:p-6 text-center space-y-4 animate-pop-in relative overflow-hidden">
        {/* Cute wiggling mascot + bell */}
        <div className="flex items-center justify-center gap-2 pt-1">
          <PlaneMascot className="w-12 h-12" />
          <div className="relative w-14 h-14 rounded-3xl bg-[#FFE3EC] border-2 border-[#FF8FAB] shadow-[0_4px_0_#FFB5CC] flex items-center justify-center animate-bell-wiggle">
            <BellRing className="w-7 h-7 text-[#FF477E]" />
            <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#FFD166] border-2 border-white flex items-center justify-center text-[10px] font-extrabold text-[#7A4E00]">
              !
            </span>
          </div>
          <SparkleDecor className="w-6 h-6" />
        </div>

        <div className="space-y-1.5">
          <h3 className="text-lg font-extrabold text-[#4A3B52]">
            {needsIosHomeScreenInstall
              ? "รับแจ้งเตือนบน iPhone ด้วยน้า~ 📱"
              : "เปิดแจ้งเตือนเข้าเครื่องด้วยน้า~ 🔔"}
          </h3>
          {needsIosHomeScreenInstall ? (
            <div className="text-xs text-[#6E5A78] leading-relaxed space-y-2 text-left bg-[#FFF5FA] border border-[#FFD6E8] rounded-2xl p-3">
              <p className="font-bold text-[#9D2B54] text-center">
                ระบบ iOS ต้องเปิดจากแอปบนหน้าจอโฮม:
              </p>
              <p>
                1. กดปุ่ม <span className="font-extrabold text-[#4A3B52]">แชร์ (⬆️)</span> ด้านล่าง Safari
              </p>
              <p>
                2. เลือก{" "}
                <span className="font-extrabold text-[#4A3B54]">
                  เพิ่มลงหน้าจอโฮม (Add to Home Screen)
                </span>
              </p>
              <p>3. เปิด PuffyTrip จากไอคอนแล้วกดอนุญาตแจ้งเตือนเข้าเครื่องได้เลย!</p>
            </div>
          ) : (
            <p className="text-xs text-[#6E5A78] leading-relaxed">
              รับ Push แจ้งเตือนระดับอุปกรณ์ทันทีเมื่อเพื่อน{" "}
              <span className="font-bold text-[#9D2B54]">เพิ่มบิล / หารเงิน</span>{" "}
              กดจ่ายคืน ขอเข้าทริป หรือปักหมุดที่เที่ยวใหม่!
            </p>
          )}
        </div>

        <div className="space-y-2 pt-1">
          {needsIosHomeScreenInstall ? (
            <button
              type="button"
              onClick={onLater}
              className="cartoon-btn w-full py-2.5 px-4 rounded-full bg-gradient-to-r from-[#FF8FAB] to-[#FF5D8F] text-white border-2 border-[#D6336C] shadow-[0_4px_0_#D6336C] text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer animate-wiggle-cute hover:brightness-105"
            >
              <Sparkles className="w-4 h-4" />
              <span>รับทราบแล้ว!</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onAllow}
                className="cartoon-btn w-full py-2.5 px-4 rounded-full bg-gradient-to-r from-[#FF8FAB] to-[#FF5D8F] text-white border-2 border-[#D6336C] shadow-[0_4px_0_#D6336C] text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer animate-wiggle-cute hover:brightness-105"
              >
                <Bell className="w-4 h-4 animate-bell-wiggle" />
                <span>อนุญาตแจ้งเตือนอุปกรณ์เลย!</span>
                <Sparkles className="w-4 h-4" />
              </button>

              <button
                type="button"
                data-ui-sound="cancel"
                onClick={onLater}
                className="cartoon-btn w-full py-1.5 rounded-full text-xs font-bold text-[#6E5A78] bg-[#FFF9FC] hover:bg-[#F8EDFF] border border-[#E5D4FF] cursor-pointer"
              >
                ไว้คราวหลัง
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function SoundPermissionModal({
  onAllow,
  onLater,
}: {
  onAllow: () => void;
  onLater: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-[#4A3B52]/35 flex items-center justify-center p-4">
      <div className="cartoon-card w-full max-w-sm bg-gradient-to-b from-[#FFF7FB] via-white to-[#F2FAFF] border-2 border-[#7CC6FE] shadow-[0_14px_32px_rgba(74,59,82,0.2)] p-5 sm:p-6 text-center space-y-4 animate-pop-in relative overflow-hidden">
        <div className="flex items-center justify-center gap-2 pt-1">
          <PlaneMascot className="w-12 h-12" />
          <div className="relative w-14 h-14 rounded-3xl bg-[#E0F2FE] border-2 border-[#7CC6FE] shadow-[0_4px_0_#93C5FD] flex items-center justify-center animate-wiggle-cute">
            <span className="text-2xl" aria-hidden="true">🔊</span>
          </div>
          <SparkleDecor className="w-6 h-6" />
        </div>

        <div className="space-y-1.5">
          <h3 className="text-lg font-extrabold text-[#4A3B52]">
            เปิดเสียงเอฟเฟคด้วยน้า~ 🔊
          </h3>
          <p className="text-xs text-[#6E5A78] leading-relaxed">
            ปลดล็อกเสียงประตูวาป เสียงปุ่มน่ารัก และเสียงฟ้าผ่าใน Dark Mode ให้ดังครบทุกจังหวะ!
          </p>
        </div>

        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={onAllow}
            className="cartoon-btn w-full py-2.5 px-4 rounded-full bg-gradient-to-r from-[#7CC6FE] to-[#38BDF8] text-white border-2 border-[#0284C7] shadow-[0_4px_0_#0284C7] text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer hover:brightness-105"
          >
            <Sparkles className="w-4 h-4" />
            <span>เปิดเสียงเอฟเฟคเลย!</span>
          </button>

          <button
            type="button"
            data-ui-sound="cancel"
            onClick={onLater}
            className="cartoon-btn w-full py-1.5 rounded-full text-xs font-bold text-[#6E5A78] bg-[#FFF9FC] hover:bg-[#F8EDFF] border border-[#E5D4FF] cursor-pointer"
          >
            ไว้คราวหลัง
          </button>
        </div>
      </div>
    </div>
  );
}
