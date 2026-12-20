"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Clock,
  ImagePlus,
  RotateCcw,
  User,
  X,
} from "lucide-react";
import {
  getExpenseMemberShare,
  isExpenseMemberSettled,
} from "@/lib/utils/expense-math";
import type {
  ExpensePaymentProof,
  TripExpense,
  TripMember,
} from "@/types/trip";

interface ExpenseDetailModalProps {
  expense: TripExpense;
  members: TripMember[];
  currentUserId: string;
  isOwner: boolean;
  onClose: () => void;
  onOpenPay: (userId: string) => void;
  onUpdateExpense: (id: string, patch: Partial<TripExpense>) => void;
  onToggleSettled: (expenseId: string, userId: string) => void;
}

interface RankedDebtorRow {
  userId: string;
  share: number;
  settled: boolean;
  pending: boolean;
  rank: number | null; // 1, 2, 3 for top 3 fastest paid debtors
  proof?: ExpensePaymentProof;
}

export default function ExpenseDetailModal({
  expense,
  members,
  currentUserId,
  isOwner,
  onClose,
  onOpenPay,
  onUpdateExpense,
  onToggleSettled,
}: ExpenseDetailModalProps) {
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const payer = members.find((m) => m.userId === expense.paidBy)?.profile;
  const canApprove = currentUserId === expense.paidBy || isOwner;

  const { rows, settledCount, pendingCount } = useMemo(() => {
    const debtors = (expense.splitAmong || []).filter(
      (uid) => uid !== expense.paidBy && getExpenseMemberShare(expense, uid) > 0
    );

    const getTimeValue = (p?: ExpensePaymentProof): number => {
      const ts = p?.uploadedAt || p?.reviewedAt || "";
      if (!ts) return Number.MAX_SAFE_INTEGER;
      const ms = new Date(ts).getTime();
      return Number.isNaN(ms) ? Number.MAX_SAFE_INTEGER : ms;
    };

    const settledIds = debtors
      .filter((uid) => isExpenseMemberSettled(expense, uid))
      .sort(
        (a, b) =>
          getTimeValue(expense.paymentProofs?.[a]) -
          getTimeValue(expense.paymentProofs?.[b])
      );

    const pendingIds = debtors
      .filter(
        (uid) =>
          !isExpenseMemberSettled(expense, uid) &&
          expense.paymentProofs?.[uid]?.status === "pending_review"
      )
      .sort(
        (a, b) =>
          getTimeValue(expense.paymentProofs?.[a]) -
          getTimeValue(expense.paymentProofs?.[b])
      );

    const unpaidIds = debtors.filter(
      (uid) =>
        !isExpenseMemberSettled(expense, uid) &&
        expense.paymentProofs?.[uid]?.status !== "pending_review"
    );

    const list: RankedDebtorRow[] = [];
    settledIds.forEach((uid, idx) => {
      list.push({
        userId: uid,
        share: getExpenseMemberShare(expense, uid),
        settled: true,
        pending: false,
        rank: idx < 3 ? idx + 1 : null,
        proof: expense.paymentProofs?.[uid],
      });
    });
    pendingIds.forEach((uid) => {
      list.push({
        userId: uid,
        share: getExpenseMemberShare(expense, uid),
        settled: false,
        pending: true,
        rank: null,
        proof: expense.paymentProofs?.[uid],
      });
    });
    unpaidIds.forEach((uid) => {
      list.push({
        userId: uid,
        share: getExpenseMemberShare(expense, uid),
        settled: false,
        pending: false,
        rank: null,
        proof: expense.paymentProofs?.[uid],
      });
    });

    return {
      rows: list,
      settledCount: settledIds.length,
      pendingCount: pendingIds.length,
    };
  }, [expense]);

  const handleApproveProof = (uid: string) => {
    if (!canApprove) return;
    const existing = expense.paymentProofs?.[uid];
    const nextSettled = new Set(expense.settledBy || []);
    nextSettled.add(uid);

    if (existing) {
      onUpdateExpense(expense.id, {
        paymentProofs: {
          ...(expense.paymentProofs || {}),
          [uid]: {
            ...existing,
            status: "approved",
            reviewedAt: new Date().toISOString(),
            reviewedBy: currentUserId,
            note: "เจ้าของบิลยืนยันรับเงินแล้ว",
          },
        },
        settledBy: Array.from(nextSettled),
      });
    } else {
      onToggleSettled(expense.id, uid);
    }
  };

  const handleRejectProof = (uid: string) => {
    if (!canApprove) return;
    const existing = expense.paymentProofs?.[uid];
    const nextSettled = new Set(expense.settledBy || []);
    nextSettled.delete(uid);

    if (existing) {
      onUpdateExpense(expense.id, {
        paymentProofs: {
          ...(expense.paymentProofs || {}),
          [uid]: {
            ...existing,
            status: "rejected",
            reviewedAt: new Date().toISOString(),
            reviewedBy: currentUserId,
            note: "ถูกตีกลับ — กรุณาแนบสลิปใหม่",
          },
        },
        settledBy: Array.from(nextSettled),
      });
    } else {
      onToggleSettled(expense.id, uid);
    }
  };

  const getRankStyle = (rank: number | null) => {
    if (rank === 1) {
      return {
        card: "border-2 border-[#F59E0B] bg-gradient-to-r from-[#FFFBEB] to-[#FEF3C7]/70",
        badge: "bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E]",
        label: "🥇 ที่ 1",
      };
    }
    if (rank === 2) {
      return {
        card: "border-2 border-[#94A3B8] bg-gradient-to-r from-[#F8FAFC] to-[#E2E8F0]/70",
        badge: "bg-[#F1F5F9] border border-[#94A3B8] text-[#334155]",
        label: "🥈 ที่ 2",
      };
    }
    if (rank === 3) {
      return {
        card: "border-2 border-[#CD7F32] bg-gradient-to-r from-[#FFF7ED] to-[#FFEDD5]/70",
        badge: "bg-[#FFEDD5] border border-[#CD7F32] text-[#9A3412]",
        label: "🥉 ที่ 3",
      };
    }
    return {
      card: "border border-[#CBD5E1] bg-[#F8FAFC]",
      badge: "",
      label: "",
    };
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#4A3B52]/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="cartoon-card w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden bg-[#FFFDF9] border-2 border-[#FFD6E8] rounded-3xl shadow-2xl animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#F5D0E2] flex items-start justify-between gap-3 shrink-0 bg-[#FFFDF9]">
          <div className="min-w-0 space-y-1">
            <h3 className="text-base font-extrabold text-[#4A3B52] truncate">
              {expense.title}
            </h3>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-extrabold text-[#D6336C]">
                {expense.amount.toLocaleString()} {expense.currency}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#FFF9DB] border border-[#FFE082] text-[11px] font-bold text-[#7A4E00]">
                👑 คนออกเงิน: {payer?.displayName || "เพื่อน"}
              </span>
            </div>
          </div>
          <button
            type="button"
            data-ui-sound="close"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#FFE3EC] hover:bg-[#FFD6E8] text-[#9D2B54] flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="ปิด"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary Bar */}
        <div className="px-4 sm:px-5 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#475569] shrink-0">
          <span>
            จ่ายแล้ว {settledCount}/{rows.length} คน
          </span>
          {pendingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[11px] font-extrabold">
              ⏳ รอตรวจสอบ {pendingCount} คน
            </span>
          )}
        </div>

        {/* Ranked Debtor List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
          {rows.length === 0 ? (
            <p className="text-xs text-center text-[#7D6B88] py-6">
              ไม่มีรายการผู้ค้างจ่ายในบิลนี้
            </p>
          ) : (
            rows.map((row) => {
              const mem = members.find((m) => m.userId === row.userId)?.profile;
              const style = getRankStyle(row.rank);
              const proof = row.proof;
              const hasActiveProof = proof && proof.status !== "rejected";
              const timeLabel = hasActiveProof
                ? proof.transferTimeText ||
                  new Date(proof.uploadedAt).toLocaleString("th-TH", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "";

              return (
                <div
                  key={row.userId}
                  className={`rounded-2xl p-3 flex items-start justify-between gap-3 ${style.card}`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    {/* Top line: Rank + Avatar + Name + Share + Status */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {style.label && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${style.badge}`}
                        >
                          {style.label}
                        </span>
                      )}
                      {mem?.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={mem.avatarUrl}
                          alt=""
                          className="w-5 h-5 rounded-full object-cover border border-white shrink-0"
                        />
                      ) : (
                        <User className="w-4 h-4 text-[#64748B] shrink-0" />
                      )}
                      <span className="text-xs sm:text-sm font-extrabold text-[#1E293B] truncate">
                        {mem?.displayName || proof?.senderName || "เพื่อน"}
                      </span>
                      <span className="text-xs font-extrabold text-[#D6336C]">
                        ฿{row.share.toFixed(2).replace(/\.00$/, "")}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          row.settled
                            ? "bg-[#DCFCE7] text-[#15803D]"
                            : row.pending
                              ? "bg-[#FEF3C7] text-[#92400E]"
                              : "bg-[#E2E8F0] text-[#475569]"
                        }`}
                      >
                        {row.settled
                          ? proof?.status === "auto_verified"
                            ? "จ่ายแล้ว (Auto ✓)"
                            : "จ่ายแล้ว ✓"
                          : row.pending
                            ? "รอตรวจสอบ ⏳"
                            : "ยังไม่จ่าย"}
                      </span>
                    </div>

                    {/* Transfer details */}
                    {hasActiveProof ? (
                      <div className="space-y-0.5 text-[11px] text-[#475569]">
                        <p className="truncate">
                          {[
                            proof.sendingBankName,
                            proof.senderAccount,
                            proof.detectedAmount !== undefined
                              ? `ยอดในสลิป ฿${proof.detectedAmount.toLocaleString()}`
                              : undefined,
                          ]
                            .filter(Boolean)
                            .join(" • ") || "แนบสลิปแล้ว"}
                        </p>
                        <p className="text-[10px] text-[#64748B] flex items-center gap-1">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>โอนเมื่อ {timeLabel}</span>
                        </p>
                      </div>
                    ) : row.settled ? (
                      <p className="text-[11px] text-[#64748B]">
                        ยืนยันรับเงินแล้ว (ไม่ใช้สลิป)
                      </p>
                    ) : null}

                    {/* Quick actions */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {!row.settled &&
                        !row.pending &&
                        (row.userId === currentUserId || canApprove) && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenPay(row.userId);
                            }}
                            className="cartoon-btn px-2.5 py-1 rounded-full bg-[#EDE2FF] hover:bg-[#E2D1FF] border border-[#C4B5FD] text-[#5B328A] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ImagePlus className="w-3 h-3" />
                            <span>จ่าย / แนบสลิป</span>
                          </button>
                        )}

                      {canApprove && row.pending && (
                        <>
                          <button
                            type="button"
                            data-ui-sound="tick-on"
                            onClick={() => handleApproveProof(row.userId)}
                            className="cartoon-btn px-2.5 py-1 rounded-full bg-[#B8F2E6] border border-[#10B981] text-[#065F46] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            <span>ยืนยัน</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRejectProof(row.userId)}
                            className="cartoon-btn px-2.5 py-1 rounded-full bg-[#FFE3EC] border border-[#FF8FAB] text-[#9D2B54] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>ตีกลับ</span>
                          </button>
                        </>
                      )}

                      {canApprove && row.settled && (
                        <button
                          type="button"
                          data-ui-sound="tick-off"
                          onClick={() => handleRejectProof(row.userId)}
                          className="px-2 py-0.5 rounded-full bg-white/80 border border-[#CBD5E1] text-[#64748B] hover:text-[#1E293B] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>ตีกลับ</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Slip Thumbnail */}
                  {hasActiveProof && proof.slipImageUrl && (
                    <button
                      type="button"
                      onClick={() => setLightboxUrl(proof.slipImageUrl)}
                      className="w-14 h-14 rounded-xl overflow-hidden border border-[#CBD5E1] bg-white shrink-0 cursor-zoom-in"
                      title="กดดูรูปสลิป"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={proof.slipImageUrl}
                        alt="สลิปโอนเงิน"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Fullscreen Slip Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
            aria-label="ปิดรูป"
          >
            <X className="w-5 h-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxUrl}
            alt="สลิปโอนเงิน"
            className="max-w-full max-h-[88vh] rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
