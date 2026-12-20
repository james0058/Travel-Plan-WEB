"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Clock,
  Crown,
  ImagePlus,
  RotateCcw,
  Sparkles,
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
  paidTimestamp?: string;
  proof?: ExpensePaymentProof;
}

function formatThaiTime(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("th-TH", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDurationDiff(fromIso?: string, toIso?: string): string {
  if (!fromIso) return "";
  const start = new Date(fromIso).getTime();
  const end = toIso ? new Date(toIso).getTime() : Date.now();
  if (Number.isNaN(start) || Number.isNaN(end)) return "";
  const diffMin = Math.max(1, Math.round((end - start) / 60_000));
  if (diffMin < 60) return `${diffMin} นาที`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr} ชม.`;
  const diffDay = Math.round(diffHr / 24);
  return `${diffDay} วัน`;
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

  const { settledRows, waitingRows, pendingCount } = useMemo(() => {
    const debtors = (expense.splitAmong || []).filter(
      (uid) => uid !== expense.paidBy && getExpenseMemberShare(expense, uid) > 0
    );

    const getPaidIso = (uid: string): string | undefined => {
      const p = expense.paymentProofs?.[uid];
      return p?.uploadedAt || p?.reviewedAt || expense.settledAt?.[uid];
    };

    const getTimeValue = (iso?: string): number => {
      if (!iso) return Number.MAX_SAFE_INTEGER;
      const ms = new Date(iso).getTime();
      return Number.isNaN(ms) ? Number.MAX_SAFE_INTEGER : ms;
    };

    const settledIds = debtors
      .filter((uid) => isExpenseMemberSettled(expense, uid))
      .sort((a, b) => getTimeValue(getPaidIso(a)) - getTimeValue(getPaidIso(b)));

    const pendingIds = debtors
      .filter(
        (uid) =>
          !isExpenseMemberSettled(expense, uid) &&
          expense.paymentProofs?.[uid]?.status === "pending_review"
      )
      .sort(
        (a, b) =>
          getTimeValue(expense.paymentProofs?.[a]?.uploadedAt) -
          getTimeValue(expense.paymentProofs?.[b]?.uploadedAt)
      );

    const unpaidIds = debtors.filter(
      (uid) =>
        !isExpenseMemberSettled(expense, uid) &&
        expense.paymentProofs?.[uid]?.status !== "pending_review"
    );

    const settledList: RankedDebtorRow[] = settledIds.map((uid, idx) => ({
      userId: uid,
      share: getExpenseMemberShare(expense, uid),
      settled: true,
      pending: false,
      rank: idx < 3 ? idx + 1 : null,
      paidTimestamp: getPaidIso(uid),
      proof: expense.paymentProofs?.[uid],
    }));

    const waitingList: RankedDebtorRow[] = [
      ...pendingIds.map((uid) => ({
        userId: uid,
        share: getExpenseMemberShare(expense, uid),
        settled: false,
        pending: true,
        rank: null,
        paidTimestamp: expense.paymentProofs?.[uid]?.uploadedAt,
        proof: expense.paymentProofs?.[uid],
      })),
      ...unpaidIds.map((uid) => ({
        userId: uid,
        share: getExpenseMemberShare(expense, uid),
        settled: false,
        pending: false,
        rank: null,
        proof: expense.paymentProofs?.[uid],
      })),
    ];

    return {
      settledRows: settledList,
      waitingRows: waitingList,
      pendingCount: pendingIds.length,
    };
  }, [expense]);

  const totalDebtors = settledRows.length + waitingRows.length;

  useEffect(() => {
    if (settledRows.length === 0) return;
    let active = true;
    import("canvas-confetti")
      .then((mod) => {
        if (!active) return;
        const confetti = mod.default;
        confetti({
          particleCount: 28,
          spread: 58,
          origin: { y: 0.32 },
          colors: ["#F59E0B", "#FDE68A", "#FF8FAB", "#E2E8F0"],
          disableForReducedMotion: true,
        });
      })
      .catch(() => {
        // Ignore confetti errors
      });
    return () => {
      active = false;
    };
    // Run once when modal opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleApproveProof = (uid: string) => {
    if (!canApprove) return;
    const existing = expense.paymentProofs?.[uid];
    const nextSettled = new Set(expense.settledBy || []);
    nextSettled.add(uid);
    const nowIso = new Date().toISOString();
    const nextSettledAt = { ...(expense.settledAt || {}), [uid]: nowIso };

    if (existing) {
      onUpdateExpense(expense.id, {
        paymentProofs: {
          ...(expense.paymentProofs || {}),
          [uid]: {
            ...existing,
            status: "approved",
            reviewedAt: nowIso,
            reviewedBy: currentUserId,
            note: "เจ้าของบิลยืนยันรับเงินแล้ว",
          },
        },
        settledBy: Array.from(nextSettled),
        settledAt: nextSettledAt,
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
    const nextSettledAt = { ...(expense.settledAt || {}) };
    delete nextSettledAt[uid];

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
        settledAt: nextSettledAt,
      });
    } else {
      onToggleSettled(expense.id, uid);
    }
  };

  const getRankMeta = (rank: number | null) => {
    if (rank === 1) {
      return {
        cardClass: "rank-card-gold",
        badgeClass: "bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E]",
        label: "🥇 ที่ 1 • ⚡ โอนไวติดจรวด",
      };
    }
    if (rank === 2) {
      return {
        cardClass: "rank-card-silver",
        badgeClass: "bg-[#F1F5F9] border border-[#94A3B8] text-[#334155]",
        label: "🥈 ที่ 2 • ✨ จ่ายไวไฟแลบ",
      };
    }
    if (rank === 3) {
      return {
        cardClass: "rank-card-bronze",
        badgeClass: "bg-[#FFEDD5] border border-[#CD7F32] text-[#9A3412]",
        label: "🥉 ที่ 3 • 🔥 ทันเวลาพอดี",
      };
    }
    return {
      cardClass: "rank-card-gray",
      badgeClass: "bg-[#E2E8F0] text-[#475569]",
      label: "",
    };
  };

  const renderPodiumSlot = (
    slotRank: 1 | 2 | 3,
    row: RankedDebtorRow | undefined,
    heightClass: string
  ) => {
    const mem = row ? members.find((m) => m.userId === row.userId)?.profile : null;
    const medal = slotRank === 1 ? "🥇" : slotRank === 2 ? "🥈" : "🥉";
    const pillarClass =
      slotRank === 1
        ? "rank-card-gold text-[#92400E]"
        : slotRank === 2
          ? "rank-card-silver text-[#334155]"
          : "rank-card-bronze text-[#9A3412]";
    const ringClass =
      slotRank === 1
        ? "border-[#F59E0B] ring-2 ring-[#FDE68A]"
        : slotRank === 2
          ? "border-[#94A3B8]"
          : "border-[#CD7F32]";

    return (
      <div className="flex flex-col items-center justify-end min-w-0 flex-1 animate-podium-rise">
        {row ? (
          <div className="flex flex-col items-center gap-1 mb-1.5 min-w-0 w-full">
            {slotRank === 1 && (
              <Crown className="w-4 h-4 text-[#F59E0B] animate-crown-float" />
            )}
            {mem?.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={mem.avatarUrl}
                alt=""
                className={`w-10 h-10 rounded-full object-cover border-2 ${ringClass} bg-white`}
              />
            ) : (
              <div
                className={`w-10 h-10 rounded-full border-2 ${ringClass} bg-white flex items-center justify-center`}
              >
                <User className="w-5 h-5 text-[#64748B]" />
              </div>
            )}
            <span className="text-[11px] font-extrabold text-[#1E293B] truncate max-w-full px-1">
              {mem?.displayName || "เพื่อน"}
            </span>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1 mb-1.5 opacity-60">
            <div className="w-9 h-9 rounded-full border-2 border-dashed border-[#CBD5E1] flex items-center justify-center text-xs">
              {medal}
            </div>
            <span className="text-[10px] font-bold text-[#94A3B8]">
              {slotRank === 1 ? "รอแชมป์" : "ว่างอยู่..."}
            </span>
          </div>
        )}
        <div
          className={`w-full ${heightClass} rounded-t-2xl flex flex-col items-center justify-center px-1 ${
            row ? pillarClass : "border border-dashed border-[#CBD5E1] bg-[#F8FAFC]/70 text-[#94A3B8]"
          }`}
        >
          <span className="text-base leading-none">{medal}</span>
          <span className="text-[10px] font-extrabold mt-0.5">
            ที่ {slotRank}
          </span>
        </div>
      </div>
    );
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
            <h3 className="text-base font-extrabold text-[#4A3B52] truncate flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#F59E0B] shrink-0" />
              <span className="truncate">{expense.title}</span>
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
            จ่ายแล้ว {settledRows.length}/{totalDebtors} คน
          </span>
          {pendingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[11px] font-extrabold">
              ⏳ รอตรวจสอบ {pendingCount} คน
            </span>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {totalDebtors === 0 ? (
            <p className="text-xs text-center text-[#7D6B88] py-6">
              ไม่มีรายการผู้ค้างจ่ายในบิลนี้
            </p>
          ) : (
            <>
              {/* Top 3 Olympic Podium */}
              <div className="rounded-2xl border border-[#F5D0E2] bg-[#FFF9FB] p-3.5 pb-0">
                <p className="text-[11px] font-extrabold text-[#9D2B54] text-center mb-2">
                  🏆 ทำเนียบโอนไว (Top 3)
                </p>
                <div className="flex items-end justify-center gap-2 pt-1">
                  {renderPodiumSlot(2, settledRows[1], "h-16")}
                  {renderPodiumSlot(1, settledRows[0], "h-22")}
                  {renderPodiumSlot(3, settledRows[2], "h-12")}
                </div>
              </div>

              {/* Zone 1: Paid Leaderboard */}
              {settledRows.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-extrabold text-[#92400E] flex items-center gap-1">
                    <span>⚡ โอนแล้ว / ยืนยันแล้ว ({settledRows.length})</span>
                  </p>
                  {settledRows.map((row, idx) => {
                    const mem = members.find((m) => m.userId === row.userId)?.profile;
                    const meta = getRankMeta(row.rank);
                    const proof = row.proof;
                    const hasActiveProof = proof && proof.status !== "rejected";
                    const timeText =
                      proof?.transferTimeText || formatThaiTime(row.paidTimestamp);
                    const speedText = formatDurationDiff(
                      expense.createdAt,
                      row.paidTimestamp
                    );

                    return (
                      <div
                        key={row.userId}
                        className={`rounded-2xl p-3 flex items-start justify-between gap-3 ${meta.cardClass}`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${meta.badgeClass}`}
                            >
                              {meta.label || `#${idx + 1}`}
                            </span>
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
                          </div>

                          {/* Timestamp & Speed */}
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#475569]">
                            {timeText && (
                              <span className="inline-flex items-center gap-1 font-bold">
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>
                                  {hasActiveProof ? "โอนเมื่อ" : "ยืนยันเมื่อ"} {timeText}
                                </span>
                              </span>
                            )}
                            {speedText && (
                              <span className="px-1.5 py-0.5 rounded-md bg-white/70 text-[10px] font-extrabold text-[#075985]">
                                ⚡ ใน {speedText}
                              </span>
                            )}
                          </div>

                          {hasActiveProof && (
                            <p className="text-[11px] text-[#475569] truncate">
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
                          )}

                          {canApprove && (
                            <div className="pt-0.5">
                              <button
                                type="button"
                                data-ui-sound="tick-off"
                                onClick={() => handleRejectProof(row.userId)}
                                className="px-2 py-0.5 rounded-full bg-white/80 border border-[#CBD5E1] text-[#64748B] hover:text-[#1E293B] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>ตีกลับ</span>
                              </button>
                            </div>
                          )}
                        </div>

                        {hasActiveProof && proof.slipImageUrl && (
                          <button
                            type="button"
                            onClick={() => setLightboxUrl(proof.slipImageUrl)}
                            className="w-14 h-14 rounded-xl overflow-hidden border border-white/80 bg-white shrink-0 cursor-zoom-in shadow-xs"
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
                  })}
                </div>
              )}

              {/* Zone 2: Waiting / Unpaid (Muted Gray Zone) */}
              {waitingRows.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <p className="text-xs font-extrabold text-[#64748B] flex items-center gap-1">
                    <span>🐢 ยังรอเงินเข้า ({waitingRows.length})</span>
                  </p>
                  {waitingRows.map((row) => {
                    const mem = members.find((m) => m.userId === row.userId)?.profile;
                    const proof = row.proof;
                    const hasActiveProof = proof && proof.status !== "rejected";
                    const waitingDuration = formatDurationDiff(expense.createdAt);

                    return (
                      <div
                        key={row.userId}
                        className="rank-card-gray rounded-2xl p-3 flex items-start justify-between gap-3 opacity-90"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {mem?.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={mem.avatarUrl}
                                alt=""
                                className="w-5 h-5 rounded-full object-cover border border-white shrink-0 grayscale-[35%]"
                              />
                            ) : (
                              <User className="w-4 h-4 text-[#64748B] shrink-0" />
                            )}
                            <span className="text-xs sm:text-sm font-extrabold text-[#334155] truncate">
                              {mem?.displayName || proof?.senderName || "เพื่อน"}
                            </span>
                            <span className="text-xs font-extrabold text-[#64748B]">
                              ฿{row.share.toFixed(2).replace(/\.00$/, "")}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                row.pending
                                  ? "bg-[#FEF3C7] text-[#92400E]"
                                  : "bg-[#E2E8F0] text-[#475569]"
                              }`}
                            >
                              {row.pending ? "⏳ รอตรวจสอบ" : "💤 ยังไม่จ่าย"}
                            </span>
                          </div>

                          {!row.pending && waitingDuration && (
                            <p className="text-[11px] text-[#64748B]">
                              🐢 ค้างมาแล้ว {waitingDuration}
                            </p>
                          )}

                          {hasActiveProof && (
                            <p className="text-[11px] text-[#475569] truncate">
                              {[
                                proof.sendingBankName,
                                proof.senderAccount,
                                proof.transferTimeText ||
                                  formatThaiTime(proof.uploadedAt),
                              ]
                                .filter(Boolean)
                                .join(" • ")}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {!row.pending &&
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
                          </div>
                        </div>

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
                  })}
                </div>
              )}
            </>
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
