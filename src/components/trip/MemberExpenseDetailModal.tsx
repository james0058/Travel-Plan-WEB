"use client";

import React, { useState } from "react";
import { Check, QrCode, Sparkles, X } from "lucide-react";
import { BrownBearIcon, SparkleDecor } from "@/components/cartoon/Mascots";
import type { TripExpense, TripMember } from "@/types/trip";

export type BudgetSummaryView = "spent" | "unpaid";

export interface MemberSpentEntry {
  expense: TripExpense;
  kind: "paid_upfront" | "settled_share";
  grossAmount: number;
  reimbursedAmount: number;
  netAmount: number;
  counterpartyName: string;
}

export interface MemberUnpaidEntry {
  expense: TripExpense;
  amount: number;
  payerName: string;
}

interface MemberExpenseDetailModalProps {
  member: TripMember;
  isSelf: boolean;
  canPay: boolean;
  currency: string;
  initialView: BudgetSummaryView;
  spentTotal: number;
  unpaidTotal: number;
  spentEntries: MemberSpentEntry[];
  unpaidEntries: MemberUnpaidEntry[];
  onClose: () => void;
  onOpenPayModal: (expenseId: string) => void;
}

export function MemberExpenseDetailModal({
  member,
  isSelf,
  canPay,
  currency,
  initialView,
  spentTotal,
  unpaidTotal,
  spentEntries,
  unpaidEntries,
  onClose,
  onOpenPayModal,
}: MemberExpenseDetailModalProps) {
  const [view, setView] = useState<BudgetSummaryView>(initialView);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#4A3B52]/40 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-gradient-to-b from-[#FFF9F2] via-[#FFFDF9] to-[#FDEEE2] border-2 border-[#C88A56] shadow-[0_14px_34px_rgba(92,54,27,0.28)] p-4 sm:p-5 space-y-3.5 animate-pop-in relative overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#EAD2BA]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={member.profile.avatarUrl}
                alt={member.profile.displayName}
                className="w-10 h-10 rounded-full border-2 border-[#C88A56] bg-[#FFF3E4] object-cover"
              />
              <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#FFF7EE] border border-[#C88A56] flex items-center justify-center">
                <BrownBearIcon className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-sm sm:text-base font-extrabold text-[#5C361B] truncate">
                  {member.profile.displayName}
                </h3>
                {isSelf && (
                  <span className="px-2 py-0.5 rounded-full bg-[#B67B52] text-white text-[10px] font-extrabold">
                    ฉัน
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#8A5A36]">
                รายละเอียดบิลและค่าใช้จ่ายในทริป
              </p>
            </div>
          </div>

          <button
            type="button"
            data-ui-sound="cancel"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="cartoon-btn w-8 h-8 rounded-full bg-[#F5E1CE] text-[#7A4B2C] hover:bg-[#ECD0B4] border-2 border-[#CFA076] shadow-[0_2px_0_#A47148] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Brown-bear sparkling 2-mode switch */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="bg-[#F3DFC8] p-1 rounded-full border-2 border-[#CFA076] shadow-[inset_0_2px_4px_rgba(122,75,44,0.12)] inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setView("spent")}
              className={`px-3 py-1 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                view === "spent"
                  ? "bg-gradient-to-r from-[#C68B59] to-[#9E6030] text-white border border-[#6E3E1E] shadow-[0_2px_0_#6E3E1E]"
                  : "text-[#7A4B2C] hover:bg-[#FFF8F0]/80"
              }`}
            >
              {view === "spent" && (
                <BrownBearIcon className="w-3.5 h-3.5 animate-bounce-soft" />
              )}
              <span>ยอดใช้จ่าย</span>
              {view === "spent" && (
                <Sparkles className="w-3 h-3 text-[#FFE699] animate-sparkle" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setView("unpaid")}
              className={`px-3 py-1 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                view === "unpaid"
                  ? "bg-gradient-to-r from-[#B67B52] to-[#8C4D3B] text-white border border-[#6E3E1E] shadow-[0_2px_0_#6E3E1E]"
                  : "text-[#7A4B2C] hover:bg-[#FFF8F0]/80"
              }`}
            >
              {view === "unpaid" && (
                <BrownBearIcon className="w-3.5 h-3.5 animate-bounce-soft" />
              )}
              <span>ค้างจ่าย</span>
              {view === "unpaid" && (
                <Sparkles className="w-3 h-3 text-[#FFE699] animate-sparkle" />
              )}
            </button>
          </div>

          <SparkleDecor className="w-5 h-5 opacity-80" />
        </div>

        {/* Summary Highlight Box */}
        <div
          className={`p-3 rounded-2xl border-2 flex items-center justify-between gap-2 ${
            view === "spent"
              ? "bg-[#FFF5E8] border-[#DFB995]"
              : "bg-[#FFF0EC] border-[#D89A84]"
          }`}
        >
          <span className="text-xs font-bold text-[#7A4B2C]">
            {view === "spent"
              ? "ยอดที่จ่ายจากระบบนี้รวม"
              : "ยอดที่ยังค้างจ่ายรวม"}
          </span>
          <span className="text-lg font-extrabold text-[#5C361B]">
            {Math.round(view === "spent" ? spentTotal : unpaidTotal).toLocaleString()}{" "}
            {currency}
          </span>
        </div>

        {/* Itemized List */}
        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {view === "spent" ? (
            spentEntries.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#8A6D57] bg-white/70 rounded-2xl border border-dashed border-[#DFB995]">
                ยังไม่มีรายการที่จ่ายในระบบสำหรับทริปนี้ 🐻
              </div>
            ) : (
              spentEntries.map((item) => (
                <div
                  key={`${item.expense.id}_${item.kind}`}
                  className="p-2.5 rounded-2xl bg-white/95 border border-[#EAD2BA] flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#4A3B52] truncate">
                      {item.expense.title}
                    </p>
                    {item.kind === "paid_upfront" ? (
                      <p className="text-[11px] text-[#7A4B2C] mt-0.5">
                        ออกเงินบิลนี้ {item.grossAmount.toLocaleString()} {currency}
                        {item.reimbursedAmount > 0 &&
                          ` (เพื่อนคืนแล้ว -${Math.round(item.reimbursedAmount).toLocaleString()})`}
                      </p>
                    ) : (
                      <p className="text-[11px] text-[#15803D] mt-0.5 flex items-center gap-1">
                        <Check className="w-3 h-3" />
                        จ่ายส่วนหารคืนให้ {item.counterpartyName}
                      </p>
                    )}
                  </div>
                  <span className="text-xs font-extrabold text-[#5C361B] shrink-0">
                    {Math.round(item.netAmount).toLocaleString()} {currency}
                  </span>
                </div>
              ))
            )
          ) : unpaidEntries.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#15803D] font-bold bg-[#F2FDF6] rounded-2xl border border-dashed border-[#86EFAC]">
              ✓ เคลียร์ครบทุกบิลแล้ว ไม่มีรายการค้างจ่าย 🐻✨
            </div>
          ) : (
            unpaidEntries.map((item) => (
              <div
                key={item.expense.id}
                className="p-2.5 rounded-2xl bg-white/95 border border-[#F0C9BA] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#4A3B52] truncate">
                    {item.expense.title}
                  </p>
                  <p className="text-[11px] text-[#9D2B54] mt-0.5">
                    ค้างจ่ายให้ {item.payerName} •{" "}
                    <span className="font-extrabold">
                      {Math.round(item.amount).toLocaleString()} {currency}
                    </span>
                  </p>
                </div>
                {canPay && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPayModal(item.expense.id);
                    }}
                    className="cartoon-btn px-2.5 py-1 rounded-full bg-[#FFE3EC] hover:bg-[#FFD6E8] border border-[#FF8FAB] text-[#9D2B54] text-[11px] font-extrabold flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <QrCode className="w-3 h-3" />
                    จ่ายเงิน
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
