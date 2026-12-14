"use client";

import React, { useMemo, useState } from "react";
import { Check, Loader2, QrCode, Sparkles, Trash2, Upload, Users, X } from "lucide-react";
import {
  getThaiBank,
  PromptPayCartoonLogo,
  THAI_BANKS,
  ThaiBankCartoonLogo,
} from "@/lib/constants/thai-banks";
import { compressAndUploadQrFile } from "@/lib/utils/promptpay-qr";
import type { TripExpense, TripMember } from "@/types/trip";

interface PaymentPreset {
  promptPay?: string;
  bankCode?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  qrCodeUrl?: string;
}

function loadSavedPaymentPreset(
  userId: string,
  existingExpenses: TripExpense[]
): PaymentPreset {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(`puffytrip_pay_${userId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as PaymentPreset;
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch {
      // Ignore storage errors
    }
  }
  const latestWithInfo = existingExpenses.find(
    (e) =>
      e.paidBy === userId &&
      Boolean(e.promptPay || e.bankCode || e.bankAccountNumber || e.qrCodeUrl)
  );
  if (!latestWithInfo) return {};
  return {
    promptPay: latestWithInfo.promptPay || "",
    bankCode: latestWithInfo.bankCode || "",
    bankAccountNumber: latestWithInfo.bankAccountNumber || "",
    bankAccountName: latestWithInfo.bankAccountName || "",
    qrCodeUrl: latestWithInfo.qrCodeUrl || "",
  };
}

function savePaymentPreset(userId: string, preset: PaymentPreset) {
  if (typeof window === "undefined") return;
  try {
    if (
      preset.promptPay ||
      preset.bankCode ||
      preset.bankAccountNumber ||
      preset.qrCodeUrl
    ) {
      window.localStorage.setItem(`puffytrip_pay_${userId}`, JSON.stringify(preset));
    }
  } catch {
    // Ignore storage quota errors
  }
}

interface ExpenseModalProps {
  tripId: string;
  currency: string;
  members: TripMember[];
  currentUserId: string;
  existingExpenses: TripExpense[];
  initialExpense?: TripExpense | null;
  onClose: () => void;
  onSave: (data: Omit<TripExpense, "id" | "createdAt">, existingId?: string) => void;
}

export function ExpenseModal({
  tripId,
  currency,
  members,
  currentUserId,
  existingExpenses,
  initialExpense,
  onClose,
  onSave,
}: ExpenseModalProps) {
  const isEditing = Boolean(initialExpense);
  const defaultPaidBy = initialExpense?.paidBy || currentUserId;
  const initialPreset = useMemo(
    () =>
      initialExpense
        ? {
            promptPay: initialExpense.promptPay || "",
            bankCode: initialExpense.bankCode || "",
            bankAccountNumber: initialExpense.bankAccountNumber || "",
            bankAccountName: initialExpense.bankAccountName || "",
            qrCodeUrl: initialExpense.qrCodeUrl || "",
          }
        : loadSavedPaymentPreset(defaultPaidBy, existingExpenses),
    [defaultPaidBy, existingExpenses, initialExpense]
  );

  const [title, setTitle] = useState(initialExpense?.title || "");
  const [amountStr, setAmountStr] = useState(
    initialExpense ? String(initialExpense.amount) : ""
  );
  const [paidBy, setPaidBy] = useState(defaultPaidBy);
  const [splitMode, setSplitMode] = useState<"equal" | "custom">(
    initialExpense?.splitMode || "equal"
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (initialExpense?.splitAmong?.length) {
      if (initialExpense.splitMode === "custom" && initialExpense.splitAmounts) {
        const nonZero = initialExpense.splitAmong.filter(
          (uid) => (initialExpense.splitAmounts?.[uid] ?? 0) > 0
        );
        if (nonZero.length > 0) return nonZero;
      }
      return initialExpense.splitAmong;
    }
    return members.map((m) => m.userId);
  });
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const m of members) {
      const val = initialExpense?.splitAmounts?.[m.userId];
      map[m.userId] = val !== undefined ? String(val) : "";
    }
    return map;
  });
  const [settledIds, setSettledIds] = useState<string[]>(
    initialExpense?.settledBy || []
  );

  const [promptPay, setPromptPay] = useState(initialPreset.promptPay || "");
  const [bankCode, setBankCode] = useState(initialPreset.bankCode || "");
  const [bankAccountNumber, setBankAccountNumber] = useState(
    initialPreset.bankAccountNumber || ""
  );
  const [bankAccountName, setBankAccountName] = useState(
    initialPreset.bankAccountName || ""
  );
  const [qrCodeUrl, setQrCodeUrl] = useState(initialPreset.qrCodeUrl || "");
  const [showBankPicker, setShowBankPicker] = useState(false);
  const [qrUploading, setQrUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const parsedTotal = parseFloat(amountStr) || 0;

  const customSum = useMemo(() => {
    return selectedIds.reduce((sum, uid) => {
      const v = parseFloat(customAmounts[uid] || "0");
      return sum + (Number.isFinite(v) && v > 0 ? v : 0);
    }, 0);
  }, [customAmounts, selectedIds]);

  const customDiff = parsedTotal - customSum;
  const selectedBank = getThaiBank(bankCode);

  const handlePayerChange = (newPaidBy: string) => {
    setPaidBy(newPaidBy);
    if (!isEditing) {
      const preset = loadSavedPaymentPreset(newPaidBy, existingExpenses);
      setPromptPay(preset.promptPay || "");
      setBankCode(preset.bankCode || "");
      setBankAccountNumber(preset.bankAccountNumber || "");
      setBankAccountName(preset.bankAccountName || "");
      setQrCodeUrl(preset.qrCodeUrl || "");
    }
  };

  const toggleParticipant = (uid: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(uid)) {
        return prev.length > 1 ? prev.filter((id) => id !== uid) : prev;
      }
      return [...prev, uid];
    });
  };

  const toggleSettledPreset = (uid: string) => {
    if (uid === paidBy) return;
    setSettledIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleDistributeEqualToCustom = () => {
    if (selectedIds.length === 0 || parsedTotal <= 0) return;
    const each = Math.floor((parsedTotal / selectedIds.length) * 100) / 100;
    const remainder =
      Math.round((parsedTotal - each * selectedIds.length) * 100) / 100;
    const next: Record<string, string> = { ...customAmounts };
    selectedIds.forEach((uid, idx) => {
      const val = idx === 0 ? each + remainder : each;
      next[uid] = val ? val.toFixed(2).replace(/\.00$/, "") : "0";
    });
    setCustomAmounts(next);
  };

  const handleSwitchMode = (mode: "equal" | "custom") => {
    setSplitMode(mode);
    if (mode === "custom" && parsedTotal > 0) {
      const hasAnyCustom = selectedIds.some(
        (uid) => (parseFloat(customAmounts[uid] || "0") || 0) > 0
      );
      if (!hasAnyCustom) {
        handleDistributeEqualToCustom();
      }
    }
  };

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setQrUploading(true);
    try {
      const url = await compressAndUploadQrFile(file);
      setQrCodeUrl(url);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "อัปโหลด QR Code ไม่สำเร็จ"
      );
    } finally {
      setQrUploading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg("กรุณากรอกชื่อรายการค่าใช้จ่าย");
      return;
    }
    if (selectedIds.length === 0) {
      setErrorMsg("กรุณาเลือกสมาชิกที่หารบิลอย่างน้อย 1 คน");
      return;
    }

    let finalTotal = parsedTotal;
    const splitAmounts: Record<string, number> = {};
    let finalSplitAmong = [...selectedIds];

    if (splitMode === "custom") {
      for (const uid of selectedIds) {
        const val = parseFloat(customAmounts[uid] || "0");
        const cleanVal =
          Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : 0;
        if (cleanVal > 0) {
          splitAmounts[uid] = cleanVal;
        }
      }
      finalSplitAmong = selectedIds.filter((uid) => (splitAmounts[uid] || 0) > 0);
      const sumCustom = Object.values(splitAmounts).reduce((a, b) => a + b, 0);
      if (sumCustom <= 0 || finalSplitAmong.length === 0) {
        setErrorMsg("กรุณากรอกยอดหารของแต่ละคนให้มากกว่า 0");
        return;
      }
      if (finalTotal <= 0) {
        finalTotal = Math.round(sumCustom * 100) / 100;
      } else if (Math.abs(finalTotal - sumCustom) > 0.5) {
        setErrorMsg(
          `ผลรวมรายคน (${sumCustom.toLocaleString()}) ยังไม่ตรงกับยอดบิลรวม (${finalTotal.toLocaleString()})`
        );
        return;
      }
    } else if (finalTotal <= 0) {
      setErrorMsg("กรุณากรอกยอดเงินรวมให้มากกว่า 0");
      return;
    }

    const cleanSettled = settledIds.filter(
      (uid) => uid !== paidBy && finalSplitAmong.includes(uid)
    );

    const paymentData: PaymentPreset = {
      promptPay: promptPay.trim(),
      bankCode: bankCode.trim(),
      bankAccountNumber: bankAccountNumber.trim(),
      bankAccountName: bankAccountName.trim(),
      qrCodeUrl: qrCodeUrl.trim(),
    };
    savePaymentPreset(paidBy, paymentData);

    onSave(
      {
        tripId,
        title: cleanTitle,
        amount: finalTotal,
        currency,
        paidBy,
        splitAmong: finalSplitAmong,
        splitMode,
        splitAmounts: splitMode === "custom" ? splitAmounts : undefined,
        settledBy: cleanSettled,
        ...paymentData,
      },
      initialExpense?.id
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#4A3B52]/40 flex items-center justify-center p-3 sm:p-4">
      <div className="cartoon-card w-full max-w-xl bg-white p-5 sm:p-6 max-h-[92vh] overflow-y-auto space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#4A3B52]">
            {isEditing ? "✏️ แก้ไขบิลค่าใช้จ่าย" : "💸 เพิ่มบิลค่าใช้จ่ายใหม่"}
          </h2>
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

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Basic info */}
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold block mb-1">
                ชื่อรายการ *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="เช่น ค่าคาเฟ่ / ค่าโรงแรม / ค่าน้ำมัน"
                className="w-full px-3.5 py-2 rounded-2xl border-2 border-[#E8D5E5] text-sm focus:outline-none focus:border-[#FF8FAB]"
              />
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">
                ยอดเงินรวม ({currency}) *
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2 rounded-2xl border-2 border-[#E8D5E5] text-sm font-bold text-[#9D2B54] focus:outline-none focus:border-[#FF8FAB]"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold block mb-1">
              ใครเป็นคนออกเงินจ่ายก่อน?
            </label>
            <select
              value={paidBy}
              onChange={(e) => handlePayerChange(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl border-2 border-[#E8D5E5] bg-white text-sm font-bold text-[#4A3B52] focus:outline-none focus:border-[#FF8FAB]"
            >
              {members.map((m) => (
                <option key={m.id} value={m.userId}>
                  {m.profile.displayName} ({m.profile.email})
                </option>
              ))}
            </select>
          </div>

          {/* Split config */}
          <div className="p-3.5 rounded-2xl bg-[#FFF7FB] border-2 border-[#FFD6E8] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#9D2B54] flex items-center gap-1.5">
                <Users className="w-4 h-4" />
                เลือกคนหาร & วิธีหาร ({selectedIds.length}/{members.length} คน)
              </span>
              <div className="flex items-center gap-1 bg-white p-1 rounded-full border border-[#F0D9E8]">
                <button
                  type="button"
                  onClick={() => handleSwitchMode("equal")}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition ${
                    splitMode === "equal"
                      ? "bg-[#FF8FAB] text-white"
                      : "text-[#6E5A78]"
                  }`}
                >
                  หารเท่ากัน
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode("custom")}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition ${
                    splitMode === "custom"
                      ? "bg-[#B185DB] text-white"
                      : "text-[#6E5A78]"
                  }`}
                >
                  หารไม่เท่า (กรอกเอง)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedIds(members.map((m) => m.userId))}
                className="px-2.5 py-1 rounded-full bg-white border border-[#E8D5E5] text-[11px] font-bold text-[#4A3B52] hover:bg-[#FFF0F6] cursor-pointer"
              >
                เลือกทุกคน
              </button>
              {splitMode === "custom" && parsedTotal > 0 && (
                <button
                  type="button"
                  onClick={handleDistributeEqualToCustom}
                  className="px-2.5 py-1 rounded-full bg-[#EDE2FF] border border-[#B185DB] text-[11px] font-bold text-[#5B328A] cursor-pointer"
                >
                  เฉลี่ยเริ่มต้นให้เท่ากัน
                </button>
              )}
              {splitMode === "custom" && customSum > 0 && Math.abs(customDiff) > 0.01 && (
                <button
                  type="button"
                  onClick={() =>
                    setAmountStr(customSum.toFixed(2).replace(/\.00$/, ""))
                  }
                  className="px-2.5 py-1 rounded-full bg-[#FFF3B0] border border-[#FFD166] text-[11px] font-bold text-[#7A4E00] cursor-pointer"
                >
                  ปรับยอดรวมเป็น {customSum.toLocaleString()}
                </button>
              )}
            </div>

            {splitMode === "custom" && (
              <div
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-between ${
                  Math.abs(customDiff) <= 0.5 && customSum > 0
                    ? "bg-[#DCFCE7] text-[#166534]"
                    : "bg-[#FFF3B0] text-[#7A4E00]"
                }`}
              >
                <span>
                  ผลรวมที่แบ่ง: {customSum.toLocaleString()} / {parsedTotal.toLocaleString()} {currency}
                </span>
                <span>
                  {Math.abs(customDiff) <= 0.5 && customSum > 0
                    ? "ตรงยอดบิลแล้ว ✓"
                    : customDiff > 0
                    ? `ยังขาด ${customDiff.toFixed(2).replace(/\.00$/, "")}`
                    : `เกินมา ${Math.abs(customDiff).toFixed(2).replace(/\.00$/, "")}`}
                </span>
              </div>
            )}

            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {members.map((m) => {
                const included = selectedIds.includes(m.userId);
                const isPayer = m.userId === paidBy;
                const isSettled = isPayer || settledIds.includes(m.userId);
                const equalShare =
                  included && selectedIds.length > 0
                    ? parsedTotal / selectedIds.length
                    : 0;

                return (
                  <div
                    key={m.id}
                    className={`flex flex-wrap items-center justify-between gap-2 p-2 rounded-2xl border transition ${
                      included
                        ? "bg-white border-[#F0D9E8]"
                        : "bg-[#F8F6FA] border-transparent opacity-60"
                    }`}
                  >
                    <button
                      type="button"
                      data-ui-sound={included ? "tick-off" : "tick-on"}
                      onClick={() => toggleParticipant(m.userId)}
                      className="flex items-center gap-2 text-left cursor-pointer"
                    >
                      <span
                        className={`w-5 h-5 rounded-md border-2 flex items-center justify-center text-xs font-extrabold ${
                          included
                            ? "bg-[#FF8FAB] border-[#E05780] text-white"
                            : "bg-white border-[#D9C7DB]"
                        }`}
                      >
                        {included ? "✓" : ""}
                      </span>
                      <span className="text-xs font-bold text-[#4A3B52]">
                        {m.profile.displayName}
                      </span>
                      {isPayer && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#FFF3B0] text-[#7A4E00] text-[10px] font-bold">
                          คนจ่ายบิล
                        </span>
                      )}
                    </button>

                    {included && (
                      <div className="flex items-center gap-2 ml-auto">
                        {splitMode === "custom" ? (
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={customAmounts[m.userId] ?? ""}
                            onChange={(e) =>
                              setCustomAmounts((prev) => ({
                                ...prev,
                                [m.userId]: e.target.value,
                              }))
                            }
                            placeholder="0"
                            className="w-24 px-2.5 py-1 rounded-xl border border-[#D9C7DB] text-xs font-bold text-right text-[#4A3B52]"
                          />
                        ) : (
                          <span className="text-xs font-extrabold text-[#9D2B54]">
                            {equalShare > 0
                              ? equalShare.toFixed(2).replace(/\.00$/, "")
                              : "0"}{" "}
                            {currency}
                          </span>
                        )}

                        {isPayer ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10px] font-bold">
                            จ่ายเองแล้ว
                          </span>
                        ) : (
                          <button
                            type="button"
                            data-ui-sound={isSettled ? "tick-off" : "tick-on"}
                            onClick={() => toggleSettledPreset(m.userId)}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold border cursor-pointer transition ${
                              isSettled
                                ? "bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]"
                                : "bg-[#FFF6FA] border-[#F0D9E8] text-[#8C7A96] hover:border-[#FF8FAB]"
                            }`}
                          >
                            {isSettled ? "✓ จ่ายแล้ว" : "ติ๊กว่าจ่ายแล้ว"}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Payment channels */}
          <div className="p-3.5 rounded-2xl bg-[#F4FAFF] border-2 border-[#BCE0FD] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#075985] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#0EA5E9]" />
                ช่องทางรับเงินโอน (ไม่บังคับ • จำค่าให้ในบิลถัดไป)
              </span>
            </div>

            {/* PromptPay */}
            <div className="flex items-center gap-2.5">
              <PromptPayCartoonLogo className="w-9 h-9" />
              <div className="flex-1">
                <label className="text-[11px] font-bold text-[#075985] block mb-0.5">
                  PromptPay (เบอร์มือถือ 10 หลัก หรือเลขบัตรฯ 13 หลัก)
                </label>
                <input
                  type="text"
                  value={promptPay}
                  onChange={(e) => setPromptPay(e.target.value)}
                  placeholder="เช่น 0812345678 (ถ้าไม่แนบ QR ระบบจะเจน QR ตามยอดให้อัตโนมัติ)"
                  className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#BCE0FD] text-xs"
                />
              </div>
            </div>

            {/* Bank account + cartoon Thai bank picker */}
            <div className="space-y-2 pt-1 border-t border-[#D8EEFE]">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-[#075985]">
                  โอนเข้าบัญชีธนาคารในไทย
                </label>
                {bankCode && (
                  <button
                    type="button"
                    onClick={() => setBankCode("")}
                    className="text-[11px] font-bold text-[#9D2B54] hover:underline cursor-pointer"
                  >
                    ล้างธนาคาร
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowBankPicker((v) => !v)}
                className="w-full px-3 py-2 rounded-xl bg-white border-2 border-[#BCE0FD] flex items-center justify-between gap-2 text-left cursor-pointer hover:border-[#7CC6FE]"
              >
                {selectedBank ? (
                  <span className="flex items-center gap-2.5">
                    <ThaiBankCartoonLogo bankCode={selectedBank.code} className="w-8 h-8" />
                    <span>
                      <span className="text-xs font-extrabold text-[#4A3B52] block">
                        {selectedBank.thaiName}
                      </span>
                      <span className="text-[10px] text-[#6E5A78]">
                        {selectedBank.shortName} • กดเพื่อเปลี่ยนธนาคาร
                      </span>
                    </span>
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-[#6E5A78]">
                    🏦 กดเลือกธนาคารในไทย (มีโลโก้การ์ตูนทุกธนาคาร)
                  </span>
                )}
                <span className="text-[11px] font-bold text-[#075985]">
                  {showBankPicker ? "ซ่อน" : "เลือกธนาคาร"}
                </span>
              </button>

              {showBankPicker && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-2 rounded-2xl bg-white border border-[#BCE0FD] max-h-48 overflow-y-auto">
                  {THAI_BANKS.map((bank) => {
                    const active = bankCode === bank.code;
                    return (
                      <button
                        key={bank.code}
                        type="button"
                        onClick={() => {
                          setBankCode(bank.code);
                          setShowBankPicker(false);
                        }}
                        className={`p-1.5 rounded-xl border text-left flex items-center gap-2 cursor-pointer transition ${
                          active
                            ? "border-[#0EA5E9] bg-[#E0F2FE] ring-1 ring-[#0EA5E9]"
                            : "border-[#E8EEF5] hover:bg-[#F8FBFF]"
                        }`}
                      >
                        <ThaiBankCartoonLogo bankCode={bank.code} className="w-7 h-7" />
                        <div className="min-w-0">
                          <p className="text-[11px] font-extrabold text-[#4A3B52] truncate">
                            {bank.shortName}
                          </p>
                          <p className="text-[10px] text-[#6E5A78] truncate">
                            {bank.thaiName}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  placeholder="เลขที่บัญชี เช่น 123-4-56789-0"
                  className="px-3 py-1.5 rounded-xl bg-white border border-[#BCE0FD] text-xs"
                />
                <input
                  type="text"
                  value={bankAccountName}
                  onChange={(e) => setBankAccountName(e.target.value)}
                  placeholder="ชื่อบัญชี (ถ้ามี)"
                  className="px-3 py-1.5 rounded-xl bg-white border border-[#BCE0FD] text-xs"
                />
              </div>
            </div>

            {/* Custom QR upload */}
            <div className="pt-1 border-t border-[#D8EEFE] flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                {qrCodeUrl ? (
                  <img
                    src={qrCodeUrl}
                    alt="QR Code"
                    className="w-12 h-12 rounded-xl object-contain bg-white border-2 border-[#7CC6FE]"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-white border-2 border-dashed border-[#7CC6FE] flex items-center justify-center text-[#0EA5E9]">
                    <QrCode className="w-6 h-6" />
                  </div>
                )}
                <div>
                  <p className="text-[11px] font-bold text-[#075985]">
                    อัปโหลดรูป QR Code ของตัวเอง
                  </p>
                  <p className="text-[10px] text-[#6E5A78]">
                    รองรับ PromptPay / แม่มณี / QR ธนาคาร
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <label className="cartoon-btn px-3 py-1.5 rounded-full bg-white text-[#075985] border-2 border-[#7CC6FE] text-[11px] font-bold flex items-center gap-1 cursor-pointer">
                  {qrUploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  {qrCodeUrl ? "เปลี่ยนรูป QR" : "อัปโหลด QR"}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleQrUpload}
                    className="hidden"
                  />
                </label>
                {qrCodeUrl && (
                  <button
                    type="button"
                    onClick={() => setQrCodeUrl("")}
                    className="p-1.5 rounded-full bg-[#FFE3EC] text-[#9D2B54] border border-[#FF8FAB] cursor-pointer"
                    title="ลบรูป QR"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-2xl bg-[#FFE3EC] border border-[#FF8FAB] text-xs font-bold text-[#9D2B54]">
              {errorMsg}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              data-ui-sound="cancel"
              onClick={onClose}
              className="cartoon-btn px-4 py-2 rounded-full bg-[#FFF9FC] hover:bg-[#F8EDFF] border-2 border-[#E5D4FF] shadow-[0_3px_0_#D8B4FE] text-xs font-bold text-[#6E5A78] cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              data-ui-sound={isEditing ? undefined : "add"}
              disabled={qrUploading}
              className="cartoon-btn px-5 py-2 rounded-full bg-[#FF8FAB] text-white border-2 border-[#E05780] shadow-[0_3px_0_#E05780] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Check className="w-4 h-4" />
              {isEditing ? "บันทึกการแก้ไขบิล" : "เพิ่มบิลลงทริป"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
