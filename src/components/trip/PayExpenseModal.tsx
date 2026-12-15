"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, Download, QrCode, X } from "lucide-react";
import {
  getThaiBank,
  PromptPayCartoonLogo,
  ThaiBankCartoonLogo,
} from "@/lib/constants/thai-banks";
import {
  getExpenseMemberShare,
  isExpenseMemberSettled,
} from "@/lib/utils/expense-math";
import {
  generatePromptPayQrDataUrl,
  normalizePromptPayTarget,
} from "@/lib/utils/promptpay-qr";
import type { TripExpense, TripMember } from "@/types/trip";

interface PayExpenseModalProps {
  expense: TripExpense;
  members: TripMember[];
  currentUserId: string;
  canManageAll: boolean;
  onClose: () => void;
  onToggleSettled: (expenseId: string, userId: string) => void;
}

export function PayExpenseModal({
  expense,
  members,
  currentUserId,
  canManageAll,
  onClose,
  onToggleSettled,
}: PayExpenseModalProps) {
  const payer = members.find((m) => m.userId === expense.paidBy)?.profile;
  const debtors = (expense.splitAmong || []).filter(
    (uid) => uid !== expense.paidBy && getExpenseMemberShare(expense, uid) > 0
  );

  const initialFocusUserId = debtors.includes(currentUserId)
    ? currentUserId
    : debtors[0] || currentUserId;
  const [focusUserId, setFocusUserId] = useState(initialFocusUserId);
  const [autoQrDataUrl, setAutoQrDataUrl] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<"pp" | "bank" | null>(null);

  const focusShare = getExpenseMemberShare(expense, focusUserId);
  const focusSettled = isExpenseMemberSettled(expense, focusUserId);
  const canToggleFocus =
    focusUserId !== expense.paidBy &&
    (focusUserId === currentUserId ||
      currentUserId === expense.paidBy ||
      canManageAll);

  const selectedBank = getThaiBank(expense.bankCode);
  const ppNorm = expense.promptPay
    ? normalizePromptPayTarget(expense.promptPay)
    : null;

  const needsAutoQr = Boolean(!expense.qrCodeUrl && expense.promptPay);

  useEffect(() => {
    if (!needsAutoQr || !expense.promptPay) return;
    let active = true;
    generatePromptPayQrDataUrl(
      expense.promptPay,
      focusShare > 0 ? focusShare : undefined
    )
      .then((url) => {
        if (active) setAutoQrDataUrl(url);
      })
      .catch(() => {
        if (active) setAutoQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [expense.promptPay, focusShare, needsAutoQr]);

  const handleCopy = async (text: string, field: "pp" | "bank") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const activeQrSrc = expense.qrCodeUrl || (needsAutoQr ? autoQrDataUrl : null);
  const hasAnyMethod = Boolean(
    expense.promptPay ||
      expense.bankCode ||
      expense.bankAccountNumber ||
      expense.qrCodeUrl
  );

  return (
    <div className="fixed inset-0 z-50 bg-[#4A3B52]/40 flex items-center justify-center p-3 sm:p-4">
      <div className="cartoon-card w-full max-w-md bg-white p-5 sm:p-6 max-h-[92vh] overflow-y-auto space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold text-[#8C7A96]">
              ช่องทางโอนเงินค่าบิล
            </p>
            <h2 className="text-lg font-extrabold text-[#4A3B52]">
              {expense.title}
            </h2>
            <p className="text-xs font-bold text-[#075985]">
              จ่ายให้: {payer?.displayName || "เพื่อนในทริป"}
            </p>
          </div>
          <button
            type="button"
            data-ui-sound="cancel"
            aria-label="ปิดหน้าต่าง"
            onClick={onClose}
            className="cartoon-btn w-8 h-8 rounded-full bg-[#FFE3EC] hover:bg-[#FFD6E8] border-2 border-[#FFB5CC] shadow-[0_2px_0_#FF8FAB] text-[#9D2B54] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Member selector for exact owed share */}
        {debtors.length > 0 && (
          <div className="p-3 rounded-2xl bg-[#FFF7FB] border-2 border-[#FFD6E8] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#6E5A78]">
                ยอดของ:
              </span>
              <select
                value={focusUserId}
                onChange={(e) => setFocusUserId(e.target.value)}
                className="px-2.5 py-1 rounded-xl bg-white border border-[#F0D9E8] text-xs font-bold text-[#4A3B52]"
              >
                {debtors.map((uid) => {
                  const m = members.find((mem) => mem.userId === uid);
                  return (
                    <option key={uid} value={uid}>
                      {m?.profile.displayName || "เพื่อน"}
                      {uid === currentUserId ? " (คุณ)" : ""}
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-2xl font-extrabold text-[#D6336C]">
                {focusShare.toFixed(2).replace(/\.00$/, "")} {expense.currency}
              </span>
              {focusSettled ? (
                <span className="px-3 py-1 rounded-full bg-[#DCFCE7] text-[#15803D] border border-[#86EFAC] text-xs font-extrabold">
                  ✓ จ่ายแล้ว
                </span>
              ) : (
                <span className="px-3 py-1 rounded-full bg-[#FFE3EC] text-[#D6336C] border border-[#FF8FAB] text-xs font-extrabold">
                  รอโอน
                </span>
              )}
            </div>
          </div>
        )}

        {/* QR Code */}
        {activeQrSrc && (
          <div className="p-4 rounded-2xl bg-[#F4FAFF] border-2 border-[#BCE0FD] flex flex-col items-center gap-2.5 text-center">
            <div className="p-2 bg-white rounded-2xl border-2 border-[#7CC6FE] shadow-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeQrSrc}
                alt="QR Code โอนเงิน"
                className="w-56 h-56 object-contain rounded-xl"
              />
            </div>
            <p className="text-[11px] font-bold text-[#075985] flex items-center gap-1">
              <QrCode className="w-3.5 h-3.5" />
              {expense.qrCodeUrl
                ? "QR Code ที่ผู้สร้างบิลอัปโหลด"
                : `PromptPay QR เจนอัตโนมัติตามยอด ${focusShare.toFixed(2).replace(/\.00$/, "")} บาท`}
            </p>
            <a
              href={activeQrSrc}
              download={`puffytrip-qr-${expense.id.slice(0, 6)}.png`}
              className="cartoon-btn px-3 py-1.5 rounded-full bg-white border border-[#7CC6FE] text-[11px] font-bold text-[#075985] flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              บันทึกรูป QR Code
            </a>
          </div>
        )}

        {/* PromptPay copy box */}
        {expense.promptPay && (
          <div className="p-3 rounded-2xl bg-white border-2 border-[#BCE0FD] flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <PromptPayCartoonLogo className="w-10 h-10" />
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[#075985]">PromptPay</p>
                <p className="text-sm font-extrabold text-[#4A3B52] truncate">
                  {ppNorm?.display || expense.promptPay}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(expense.promptPay || "", "pp")}
              className="cartoon-btn px-3 py-1.5 rounded-full bg-[#E0F2FE] border border-[#7CC6FE] text-xs font-bold text-[#075985] flex items-center gap-1 shrink-0 cursor-pointer"
            >
              {copiedField === "pp" ? (
                <>
                  <Check className="w-3.5 h-3.5" /> คัดลอกแล้ว
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> คัดลอก
                </>
              )}
            </button>
          </div>
        )}

        {/* Thai bank box */}
        {(selectedBank || expense.bankAccountNumber) && (
          <div className="p-3 rounded-2xl bg-white border-2 border-[#E8D5E5] flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <ThaiBankCartoonLogo
                bankCode={selectedBank?.code}
                className="w-11 h-11"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[#6E5A78]">
                  {selectedBank
                    ? `${selectedBank.thaiName} (${selectedBank.shortName})`
                    : "บัญชีธนาคาร"}
                </p>
                {expense.bankAccountNumber && (
                  <p className="text-sm font-extrabold text-[#4A3B52] truncate">
                    {expense.bankAccountNumber}
                  </p>
                )}
                {expense.bankAccountName && (
                  <p className="text-[11px] font-semibold text-[#8C7A96] truncate">
                    ชื่อบัญชี: {expense.bankAccountName}
                  </p>
                )}
              </div>
            </div>
            {expense.bankAccountNumber && (
              <button
                type="button"
                onClick={() => handleCopy(expense.bankAccountNumber || "", "bank")}
                className="cartoon-btn px-3 py-1.5 rounded-full bg-[#FFF3B0] border border-[#FFD166] text-xs font-bold text-[#7A4E00] flex items-center gap-1 shrink-0 cursor-pointer"
              >
                {copiedField === "bank" ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> คัดลอกแล้ว
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> คัดลอกเลข
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {!hasAnyMethod && (
          <div className="p-4 rounded-2xl bg-[#FFF6FA] border-2 border-dashed border-[#F0D9E8] text-center text-xs text-[#8C7A96]">
            ผู้สร้างบิลยังไม่ได้ระบุ PromptPay, เลขบัญชีธนาคาร หรือรูป QR Code (กดแก้ไขบิลเพื่อเพิ่มได้เลย)
          </div>
        )}

        {canToggleFocus && (
          <button
            type="button"
            data-ui-sound={focusSettled ? "tick-off" : "tick-on"}
            onClick={() => {
              onToggleSettled(expense.id, focusUserId);
            }}
            className={`cartoon-btn w-full py-2.5 rounded-2xl border-2 text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer ${
              focusSettled
                ? "bg-white border-[#E8D5E5] text-[#6E5A78]"
                : "bg-[#B8F2E6] border-[#10B981] text-[#065F46]"
            }`}
          >
            <Check className="w-4 h-4" />
            {focusSettled ? "ยกเลิกสถานะจ่ายแล้ว (กลับเป็นรอโอน)" : "จ่ายแล้ว ✓ อัปเดตสถานะ"}
          </button>
        )}
      </div>
    </div>
  );
}
