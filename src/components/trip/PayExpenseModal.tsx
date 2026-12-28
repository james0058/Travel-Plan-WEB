"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  Download,
  ImagePlus,
  Loader2,
  QrCode,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  getThaiBank,
  PromptPayCartoonLogo,
  ThaiBankCartoonLogo,
} from "@/lib/constants/thai-banks";
import {
  getExpenseMemberShare,
  isExpenseMemberSettled,
} from "@/lib/utils/expense-math";
import { generatePromptPayQrDataUrl, normalizePromptPayTarget } from "@/lib/utils/promptpay-qr";
import { verifyThaiBankSlip } from "@/lib/utils/thai-slip-verify";
import {
  connectGoogleDrivePopup,
  uploadImageToGoogleDrive,
} from "@/lib/utils/upload-image";
import type {
  ExpensePaymentProof,
  Trip,
  TripExpense,
  TripMember,
  UserProfile,
} from "@/types/trip";

interface PayExpenseModalProps {
  trip: Trip;
  expense: TripExpense;
  expenses: TripExpense[];
  members: TripMember[];
  currentUser: UserProfile;
  currentUserId: string;
  googleClientId: string;
  canManageAll: boolean;
  initialUserId?: string;
  onClose: () => void;
  onToggleSettled: (expenseId: string, userId: string) => void;
  onUpdateExpense: (id: string, patch: Partial<TripExpense>) => void;
}

export function PayExpenseModal({
  trip,
  expense,
  expenses,
  members,
  currentUser,
  currentUserId,
  googleClientId,
  canManageAll,
  initialUserId,
  onClose,
  onToggleSettled,
  onUpdateExpense,
}: PayExpenseModalProps) {
  const payer = members.find((m) => m.userId === expense.paidBy)?.profile;
  const debtors = (expense.splitAmong || []).filter(
    (uid) => uid !== expense.paidBy && getExpenseMemberShare(expense, uid) > 0
  );

  const defaultFocus =
    initialUserId && debtors.includes(initialUserId)
      ? initialUserId
      : debtors.includes(currentUserId)
        ? currentUserId
        : debtors[0] || currentUserId;

  const [focusUserId, setFocusUserId] = useState(defaultFocus);
  const [autoQrDataUrl, setAutoQrDataUrl] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<"pp" | "bank" | null>(null);

  const [verifyingStep, setVerifyingStep] = useState<string | null>(null);
  const [slipError, setSlipError] = useState("");
  const [needsDriveConnect, setNeedsDriveConnect] = useState(false);
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const focusShare = getExpenseMemberShare(expense, focusUserId);
  const focusSettled = isExpenseMemberSettled(expense, focusUserId);
  const canApprove = currentUserId === expense.paidBy || canManageAll;
  const canUploadSlip =
    focusUserId !== expense.paidBy &&
    (focusUserId === currentUserId || canApprove);

  const focusProof = expense.paymentProofs?.[focusUserId];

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

  const historyProofs = useMemo(() => {
    const entries = Object.values(expense.paymentProofs || {}).filter(
      (p) => p.status !== "rejected"
    );
    return entries.sort(
      (a, b) =>
        new Date(a.uploadedAt).getTime() - new Date(b.uploadedAt).getTime()
    );
  }, [expense.paymentProofs]);

  const handleCopy = async (text: string, field: "pp" | "bank") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSlipUpload = async (file: File | undefined) => {
    if (!file || !canUploadSlip) return;
    setSlipError("");
    setNeedsDriveConnect(false);
    setVerifyingStep("กำลังเตรียมตรวจสอบสลิป...");

    try {
      const verify = await verifyThaiBankSlip({
        file,
        expectedAmount: focusShare,
        expenses,
        currentExpenseId: expense.id,
        currentUserId: focusUserId,
        onStep: (msg) => setVerifyingStep(msg),
      });

      if (!verify.ok) {
        setSlipError(verify.duplicateError || "สลิปไม่ถูกต้อง");
        return;
      }

      setVerifyingStep("กำลังบันทึกรูปสลิปลง Google Drive...");
      const uploadRes = await uploadImageToGoogleDrive({
        file,
        tripId: trip.id,
        tripTitle: trip.title,
        uploaderName: currentUser.displayName,
        uploaderAvatarUrl: currentUser.avatarUrl,
        prefix: "slip",
        caption: `สลิป: ${expense.title}`,
      });

      if (!uploadRes.url) {
        if (uploadRes.driveNotConnected) setNeedsDriveConnect(true);
        setSlipError(uploadRes.error || "อัปโหลดสลิปไม่สำเร็จ");
        return;
      }

      const proof: ExpensePaymentProof = {
        userId: focusUserId,
        slipImageUrl: uploadRes.url,
        status: verify.status,
        qrValid: verify.qrValid,
        transRef: verify.transRef,
        sendingBankCode: verify.sendingBankCode,
        sendingBankName: verify.sendingBankName,
        senderName: verify.senderName,
        receiverName: verify.receiverName,
        senderAccount: verify.senderAccount,
        detectedAmount: verify.detectedAmount,
        transferTimeText: verify.transferTimeText,
        note: verify.note,
        uploadedAt: new Date().toISOString(),
      };

      const nextProofs = {
        ...(expense.paymentProofs || {}),
        [focusUserId]: proof,
      };
      const nextSettled = new Set(expense.settledBy || []);
      const nextSettledAt = { ...(expense.settledAt || {}) };
      if (verify.status === "auto_verified") {
        nextSettled.add(focusUserId);
        nextSettledAt[focusUserId] = proof.uploadedAt;
      } else {
        nextSettled.delete(focusUserId);
        delete nextSettledAt[focusUserId];
      }

      onUpdateExpense(expense.id, {
        paymentProofs: nextProofs,
        settledBy: Array.from(nextSettled),
        settledAt: nextSettledAt,
      });
    } finally {
      setVerifyingStep(null);
    }
  };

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

  const activeQrSrc = expense.qrCodeUrl || autoQrDataUrl;
  const hasAnyMethod = Boolean(
    activeQrSrc || expense.promptPay || expense.bankAccountNumber || selectedBank
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="cartoon-card w-full max-w-md max-h-[90vh] overflow-y-auto p-5 bg-[#FFFDF9] space-y-4 animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-base font-extrabold text-[#4A3B52] truncate">
              💸 โอนเงินคืน {payer?.displayName || "เพื่อน"}
            </h3>
            <p className="text-xs text-[#7D6B88] truncate">{expense.title}</p>
          </div>
          <button
            type="button"
            data-ui-sound="close"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#FFE3EC] text-[#9D2B54] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Select debtor */}
        {debtors.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {debtors.map((uid) => {
              const mem = members.find((m) => m.userId === uid);
              const active = uid === focusUserId;
              const settled = isExpenseMemberSettled(expense, uid);
              const proof = expense.paymentProofs?.[uid];
              const isPending = !settled && proof?.status === "pending_review";
              return (
                <button
                  key={uid}
                  type="button"
                  onClick={() => {
                    setFocusUserId(uid);
                    setSlipError("");
                  }}
                  className={`px-2.5 py-1 rounded-full border text-xs font-bold cursor-pointer ${
                    active
                      ? "bg-[#FF8FAB] border-[#FF5D8F] text-white"
                      : settled
                        ? "bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]"
                        : isPending
                          ? "bg-[#FEF3C7] border-[#FCD34D] text-[#92400E]"
                          : "bg-white border-[#E8D5E5] text-[#6E5A78]"
                  }`}
                >
                  {mem?.profile.displayName || "เพื่อน"}
                  {settled ? " ✓" : isPending ? " ⏳" : ""}
                </button>
              );
            })}
          </div>
        )}

        {/* Amount due banner */}
        <div className="p-3 rounded-2xl bg-[#FFF0F6] border-2 border-[#FFD6E8] flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-[#9D2B54]">ยอดที่ต้องโอน</p>
            <p className="text-xl font-extrabold text-[#D6336C]">
              {focusShare.toFixed(2).replace(/\.00$/, "")} {expense.currency}
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-extrabold ${
              focusSettled
                ? "bg-[#DCFCE7] text-[#15803D]"
                : focusProof?.status === "pending_review"
                  ? "bg-[#FEF3C7] text-[#92400E]"
                  : "bg-[#FFE3EC] text-[#9D2B54]"
            }`}
          >
            {focusSettled
              ? "✓ จ่ายแล้ว"
              : focusProof?.status === "pending_review"
                ? "⏳ รอเจ้าของบิลตรวจ"
                : "รอโอน"}
          </span>
        </div>

        {/* QR Code display */}
        {activeQrSrc && (
          <div className="p-3.5 rounded-2xl bg-[#F4FAFF] border-2 border-[#BCE0FD] flex flex-col items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeQrSrc}
              alt="QR Code โอนเงิน"
              className="w-48 h-48 rounded-2xl bg-white p-2 border border-[#7CC6FE] object-contain"
            />
            <p className="text-[11px] font-bold text-[#075985] flex items-center gap-1 text-center">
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

        {/* Slip upload & verification section */}
        {canUploadSlip && !focusSettled && (
          <div className="space-y-2 pt-1">
            <label className="cartoon-btn w-full py-2.5 px-4 rounded-2xl bg-[#EDE2FF] hover:bg-[#E2D1FF] border-2 border-[#C4B5FD] text-[#5B328A] text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer">
              {verifyingStep ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{verifyingStep}</span>
                </>
              ) : (
                <>
                  <ImagePlus className="w-4 h-4" />
                  <span>
                    {focusProof?.status === "pending_review"
                      ? "แนบสลิปใหม่ (แทนรูปเดิม)"
                      : "แนบสลิปโอนเงิน (ตรวจอัตโนมัติ)"}
                  </span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                disabled={Boolean(verifyingStep)}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  void handleSlipUpload(file);
                }}
              />
            </label>

            {slipError && (
              <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-2.5 text-xs text-[#991B1B] space-y-1.5">
                <div className="flex items-start gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{slipError}</span>
                </div>
                {needsDriveConnect && (
                  <button
                    type="button"
                    disabled={connectingDrive}
                    onClick={async () => {
                      setConnectingDrive(true);
                      const res = await connectGoogleDrivePopup({
                        googleClientId,
                        userId: currentUser.id,
                        userEmail: currentUser.email,
                      });
                      setConnectingDrive(false);
                      if (res.ok) {
                        setNeedsDriveConnect(false);
                        setSlipError("");
                      } else if (res.error) {
                        setSlipError(res.error);
                      }
                    }}
                    className="px-3 py-1 rounded-full bg-[#6B21A8] hover:bg-[#581C87] text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-60"
                  >
                    {connectingDrive ? "กำลังเชื่อมต่อ..." : "เชื่อมต่อ Google Drive"}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Owner / Payer review controls */}
        {canApprove && focusUserId !== expense.paidBy && (
          <div className="flex flex-wrap gap-2">
            {focusProof?.status === "pending_review" && (
              <>
                <button
                  type="button"
                  data-ui-sound="tick-on"
                  onClick={() => handleApproveProof(focusUserId)}
                  className="cartoon-btn flex-1 py-2 px-3 rounded-2xl bg-[#B8F2E6] border-2 border-[#10B981] text-[#065F46] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  ยืนยันรับเงินแล้ว
                </button>
                <button
                  type="button"
                  onClick={() => handleRejectProof(focusUserId)}
                  className="cartoon-btn py-2 px-3 rounded-2xl bg-[#FFE3EC] border-2 border-[#FF8FAB] text-[#9D2B54] text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  ตีกลับสลิป
                </button>
              </>
            )}

            {focusSettled && (
              <button
                type="button"
                data-ui-sound="tick-off"
                onClick={() => handleRejectProof(focusUserId)}
                className="cartoon-btn w-full py-2 rounded-2xl bg-white border-2 border-[#E8D5E5] text-[#6E5A78] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                ตีกลับเป็นรอจ่าย
              </button>
            )}

            {!focusSettled && focusProof?.status !== "pending_review" && (
              <button
                type="button"
                data-ui-sound="tick-on"
                onClick={() => handleApproveProof(focusUserId)}
                className="cartoon-btn w-full py-2 rounded-2xl bg-[#DCFCE7] border-2 border-[#86EFAC] text-[#15803D] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                ยืนยันรับเงิน (เงินสด/ไม่ใช้สลิป)
              </button>
            )}
          </div>
        )}

        {/* Chronological Transfer History */}
        {historyProofs.length > 0 && (
          <div className="pt-2 border-t border-dashed border-[#E8D5E5] space-y-2">
            <p className="text-xs font-extrabold text-[#4A3B52] flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
              <span>ประวัติการโอน ({historyProofs.length})</span>
            </p>
            <div className="space-y-2">
              {historyProofs.map((proof) => {
                const mem = members.find((m) => m.userId === proof.userId);
                const isAuto = proof.status === "auto_verified";
                const isApproved = proof.status === "approved";
                const timeLabel =
                  proof.transferTimeText ||
                  new Date(proof.uploadedAt).toLocaleString("th-TH", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  });
                return (
                  <div
                    key={proof.userId}
                    className="p-2.5 rounded-2xl bg-white border border-[#E8D5E5] flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-extrabold text-[#4A3B52] truncate">
                          {mem?.profile.displayName || proof.senderName || "สมาชิก"}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            isAuto || isApproved
                              ? "bg-[#DCFCE7] text-[#15803D]"
                              : "bg-[#FEF3C7] text-[#92400E]"
                          }`}
                        >
                          {isAuto || isApproved ? "จ่ายแล้ว" : "รอตรวจ ⏳"}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6E5A78] truncate">
                        {[
                          proof.sendingBankName,
                          proof.senderAccount,
                          proof.detectedAmount !== undefined
                            ? `฿${proof.detectedAmount.toLocaleString()}`
                            : undefined,
                        ]
                          .filter(Boolean)
                          .join(" • ") || "แนบสลิปแล้ว"}
                      </p>
                      <p className="text-[10px] text-[#8C7A96] flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{timeLabel}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLightboxUrl(proof.slipImageUrl)}
                      className="w-12 h-12 rounded-xl overflow-hidden border border-[#FFD6E8] shrink-0 cursor-zoom-in"
                      title="ดูรูปสลิป"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={proof.slipImageUrl}
                        alt="สลิปโอนเงิน"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Slip Lightbox */}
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
