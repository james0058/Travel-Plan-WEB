"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Clock,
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
  rank: number | null;
  paidTimestamp?: string;
  proof?: ExpensePaymentProof;
}

function KawaiiCrownSvg({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 30" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 23L2 9L10 15L18 4L26 15L34 9L32 23H4Z"
        fill="#FFD166"
        stroke="#4A3B52"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <rect
        x="4"
        y="22"
        width="28"
        height="5"
        rx="2.5"
        fill="#FFB703"
        stroke="#4A3B52"
        strokeWidth="2.2"
      />
      <circle cx="18" cy="14" r="2.2" fill="#FF5D8F" />
      <circle cx="10.5" cy="17.5" r="1.4" fill="#FFFDF9" />
      <circle cx="25.5" cy="17.5" r="1.4" fill="#FFFDF9" />
    </svg>
  );
}

function KawaiiMedalSvg({
  rank,
  className = "w-5 h-5",
}: {
  rank: 1 | 2 | 3;
  className?: string;
}) {
  const fill =
    rank === 1 ? "#FFD166" : rank === 2 ? "#DCE6F2" : "#F4A261";
  const ribbon =
    rank === 1 ? "#FF5D8F" : rank === 2 ? "#7CC6FE" : "#B185DB";
  return (
    <svg viewBox="0 0 28 32" fill="none" className={className} aria-hidden="true">
      <path
        d="M8 2H13L15 10H10L8 2Z"
        fill={ribbon}
        stroke="#4A3B52"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M20 2H15L13 10H18L20 2Z"
        fill={ribbon}
        stroke="#4A3B52"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle
        cx="14"
        cy="19"
        r="9.5"
        fill={fill}
        stroke="#4A3B52"
        strokeWidth="2"
      />
      <circle cx="10.8" cy="18" r="1.1" fill="#4A3B52" />
      <circle cx="17.2" cy="18" r="1.1" fill="#4A3B52" />
      <path
        d="M12 21.2C12.8 22.3 15.2 22.3 16 21.2"
        stroke="#4A3B52"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="9.2" cy="20" r="1.2" fill="#FF8FAB" opacity="0.7" />
      <circle cx="18.8" cy="20" r="1.2" fill="#FF8FAB" opacity="0.7" />
    </svg>
  );
}

function KawaiiTurtleSvg({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 26" fill="none" className={className} aria-hidden="true">
      <ellipse
        cx="14"
        cy="16"
        rx="10"
        ry="7"
        fill="#A7F3D0"
        stroke="#4A3B52"
        strokeWidth="2"
      />
      <path
        d="M14 9V16M9 12L14 16L19 12"
        stroke="#4A3B52"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle
        cx="25"
        cy="14"
        r="4.2"
        fill="#6EE7B7"
        stroke="#4A3B52"
        strokeWidth="2"
      />
      <circle cx="26.2" cy="13.4" r="1" fill="#4A3B52" />
      <circle cx="25.5" cy="15.3" r="1" fill="#FF8FAB" opacity="0.8" />
      <path
        d="M7 22V24M19 22V24"
        stroke="#4A3B52"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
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
        badgeClass: "bg-[#FFF8DC] border border-[#F4A900] text-[#7A4E00]",
        label: "ที่ 1 • โอนไวติดจรวด",
      };
    }
    if (rank === 2) {
      return {
        cardClass: "rank-card-silver",
        badgeClass: "bg-white border border-[#A8B9CF] text-[#4A3B52]",
        label: "ที่ 2 • จ่ายไวไฟแลบ",
      };
    }
    if (rank === 3) {
      return {
        cardClass: "rank-card-bronze",
        badgeClass: "bg-[#FFF4EB] border border-[#E08E52] text-[#7A3E12]",
        label: "ที่ 3 • ทันเวลาพอดี",
      };
    }
    return {
      cardClass: "rank-card-gray",
      badgeClass: "bg-[#EDE8F5] text-[#6E5A78]",
      label: "",
    };
  };

  const renderPodiumSlot = (
    slotRank: 1 | 2 | 3,
    row: RankedDebtorRow | undefined,
    heightClass: string
  ) => {
    const mem = row ? members.find((m) => m.userId === row.userId)?.profile : null;
    const pillarClass =
      slotRank === 1
        ? "rank-card-gold text-[#7A4E00]"
        : slotRank === 2
          ? "rank-card-silver text-[#4A3B52]"
          : "rank-card-bronze text-[#7A3E12]";
    const ringClass =
      slotRank === 1
        ? "border-[#F4A900] ring-2 ring-[#FFE680]"
        : slotRank === 2
          ? "border-[#A8B9CF]"
          : "border-[#E08E52]";

    return (
      <div className="flex flex-col items-center justify-end min-w-0 flex-1 animate-podium-rise">
        {row ? (
          <div className="flex flex-col items-center gap-1 mb-1.5 min-w-0 w-full">
            {slotRank === 1 && <KawaiiCrownSvg className="w-6 h-5" />}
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
                <User className="w-5 h-5 text-[#6E5A78]" />
              </div>
            )}
            <span className="text-[11px] font-extrabold text-[#4A3B52] truncate max-w-full px-1">
              {mem?.displayName || "เพื่อน"}
            </span>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1 mb-1.5 opacity-75">
            <div className="w-9 h-9 rounded-full border-2 border-dashed border-[#E8D5E5] bg-white/70 flex items-center justify-center">
              <KawaiiMedalSvg rank={slotRank} className="w-5 h-5 opacity-70" />
            </div>
            <span className="text-[10px] font-bold text-[#8C7A96]">
              {slotRank === 1 ? "รอแชมป์" : "ว่างอยู่..."}
            </span>
          </div>
        )}
        <div
          className={`w-full ${heightClass} rounded-2xl flex flex-col items-center justify-center px-1 ${
            row
              ? pillarClass
              : "border-2 border-dashed border-[#E8D5E5] bg-white/70 text-[#8C7A96]"
          }`}
        >
          <KawaiiMedalSvg rank={slotRank} className="w-5 h-5" />
          <span className="text-[10px] font-extrabold mt-0.5">
            ที่ {slotRank}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="cartoon-card w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden bg-[#FFFDF9] border-2 border-[#FFD6E8] rounded-3xl animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#F5D0E2] flex items-start justify-between gap-3 shrink-0 bg-[#FFFDF9]">
          <div className="min-w-0 space-y-1">
            <h3 className="text-base font-extrabold text-[#4A3B52] truncate flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#F4A900] shrink-0" />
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
        <div className="px-4 sm:px-5 py-2 bg-[#FFF5FA] border-b border-[#F5D0E2] flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#6E5A78] shrink-0">
          <span>
            จ่ายแล้ว {settledRows.length}/{totalDebtors} คน
          </span>
          {pendingCount > 0 && (
            <span className="px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[11px] font-extrabold">
              ⏳ รอตรวจสอบ {pendingCount} คน
            </span>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
          {totalDebtors === 0 ? (
            <p className="text-xs text-center text-[#7D6B88] py-6">
              ไม่มีรายการผู้ค้างจ่ายในบิลนี้
            </p>
          ) : (
            <>
              {/* Cute Rounded Pastel Podium */}
              <div className="rounded-3xl border-2 border-[#FFD6E8] bg-gradient-to-b from-[#FFF5FA] to-[#FFFDF9] p-4 pb-3">
                <p className="text-[11px] font-extrabold text-[#9D2B54] text-center mb-2">
                  🏆 ทำเนียบโอนไว (Top 3)
                </p>
                <div className="flex items-end justify-center gap-2.5 pt-1">
                  {renderPodiumSlot(2, settledRows[1], "h-16")}
                  {renderPodiumSlot(1, settledRows[0], "h-22")}
                  {renderPodiumSlot(3, settledRows[2], "h-13")}
                </div>
              </div>

              {/* Zone 1: Paid Leaderboard */}
              {settledRows.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-extrabold text-[#7A4E00] flex items-center gap-1">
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
                        className={`rounded-3xl p-3.5 flex items-start justify-between gap-3 ${meta.cardClass}`}
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {row.rank ? (
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 ${meta.badgeClass}`}
                              >
                                <KawaiiMedalSvg
                                  rank={row.rank as 1 | 2 | 3}
                                  className="w-3.5 h-3.5"
                                />
                                <span>{meta.label}</span>
                              </span>
                            ) : (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${meta.badgeClass}`}
                              >
                                #{idx + 1}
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
                              <User className="w-4 h-4 text-[#6E5A78] shrink-0" />
                            )}
                            <span className="text-xs sm:text-sm font-extrabold text-[#4A3B52] truncate">
                              {mem?.displayName || proof?.senderName || "เพื่อน"}
                            </span>
                            <span className="text-xs font-extrabold text-[#D6336C]">
                              ฿{row.share.toFixed(2).replace(/\.00$/, "")}
                            </span>
                            <span className="text-xs font-extrabold text-[#15803D]">
                              จ่ายแล้ว
                            </span>
                          </div>

                          {/* Timestamp & Speed */}
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6E5A78]">
                            {timeText && (
                              <span className="inline-flex items-center gap-1 font-bold">
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>
                                  {hasActiveProof ? "โอนเมื่อ" : "ยืนยันเมื่อ"} {timeText}
                                </span>
                              </span>
                            )}
                            {speedText && (
                              <span className="px-2 py-0.5 rounded-full bg-white/80 text-[10px] font-extrabold text-[#075985]">
                                ⚡ ใน {speedText}
                              </span>
                            )}
                          </div>

                          {hasActiveProof && (
                            <>
                              {(proof.senderName || proof.receiverName) && (
                                <p className="text-[11px] text-[#6E5A78] truncate">
                                  {proof.senderName || mem?.displayName || "ผู้โอน"} →{" "}
                                  {proof.receiverName || payer?.displayName || "ผู้รับ"}
                                </p>
                              )}
                              <p className="text-[11px] text-[#6E5A78] truncate">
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
                            </>
                          )}

                          {canApprove && (
                            <div className="pt-0.5">
                              <button
                                type="button"
                                data-ui-sound="tick-off"
                                onClick={() => handleRejectProof(row.userId)}
                                className="px-2.5 py-0.5 rounded-full bg-white/85 border border-[#E8D5E5] text-[#6E5A78] hover:text-[#4A3B52] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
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
                            className="w-14 h-14 rounded-2xl overflow-hidden border-2 border-white bg-white shrink-0 cursor-zoom-in shadow-xs"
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

              {/* Zone 2: Waiting / Unpaid (Soft Gray Zone with Kawaii Turtle) */}
              {waitingRows.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <p className="text-xs font-extrabold text-[#6E5A78] flex items-center gap-1.5">
                    <KawaiiTurtleSvg className="w-5 h-4 shrink-0" />
                    <span>ยังรอเงินเข้า ({waitingRows.length})</span>
                  </p>
                  {waitingRows.map((row) => {
                    const mem = members.find((m) => m.userId === row.userId)?.profile;
                    const proof = row.proof;
                    const hasActiveProof = proof && proof.status !== "rejected";
                    const waitingDuration = formatDurationDiff(expense.createdAt);

                    return (
                      <div
                        key={row.userId}
                        className="rank-card-gray rounded-3xl p-3.5 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {mem?.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={mem.avatarUrl}
                                alt=""
                                className="w-5 h-5 rounded-full object-cover border border-white shrink-0"
                              />
                            ) : (
                              <User className="w-4 h-4 text-[#8C7A96] shrink-0" />
                            )}
                            <span className="text-xs sm:text-sm font-extrabold text-[#4A3B52] truncate">
                              {mem?.displayName || proof?.senderName || "เพื่อน"}
                            </span>
                            <span className="text-xs font-extrabold text-[#6E5A78]">
                              ฿{row.share.toFixed(2).replace(/\.00$/, "")}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                row.pending
                                  ? "bg-[#FEF3C7] text-[#92400E]"
                                  : "bg-[#EDE8F5] text-[#6E5A78]"
                              }`}
                            >
                              {row.pending ? "⏳ รอตรวจสอบ" : "💤 ยังไม่จ่าย"}
                            </span>
                          </div>

                          {!row.pending && waitingDuration && (
                            <p className="text-[11px] text-[#8C7A96] flex items-center gap-1">
                              <KawaiiTurtleSvg className="w-4 h-3.5 shrink-0" />
                              <span>ค้างมาแล้ว {waitingDuration}</span>
                            </p>
                          )}

                          {hasActiveProof && (
                            <p className="text-[11px] text-[#6E5A78] truncate">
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
                                  className="cartoon-btn px-3 py-1 rounded-full bg-[#EDE2FF] hover:bg-[#E2D1FF] border border-[#C4B5FD] text-[#5B328A] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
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
                                  className="cartoon-btn px-3 py-1 rounded-full bg-[#B8F2E6] border border-[#10B981] text-[#065F46] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>ยืนยัน</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRejectProof(row.userId)}
                                  className="cartoon-btn px-3 py-1 rounded-full bg-[#FFE3EC] border border-[#FF8FAB] text-[#9D2B54] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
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
                            className="w-14 h-14 rounded-2xl overflow-hidden border-2 border-white bg-white shrink-0 cursor-zoom-in"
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
          onClick={(e) => {
            e.stopPropagation();
            setLightboxUrl(null);
          }}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxUrl(null);
            }}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-black/75 hover:bg-black/90 text-white border-2 border-white/85 shadow-lg flex items-center justify-center cursor-pointer"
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
