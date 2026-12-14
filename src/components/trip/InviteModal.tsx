"use client";

import React, { useState } from "react";
import { Check, Copy, Link2, Mail, Send, X } from "lucide-react";
import type { Trip, TripInvite } from "@/types/trip";

interface InviteModalProps {
  trip: Trip;
  invites: TripInvite[];
  onClose: () => void;
  onSendEmailInvite: (email: string) => void;
}

export default function InviteModal({
  trip,
  invites,
  onClose,
  onSendEmailInvite,
}: InviteModalProps) {
  const [email, setEmail] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const inviteUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/join/${trip.inviteCode}`
      : `/join/${trip.inviteCode}`;

  const copyText = async (text: string, type: "link" | "code") => {
    await navigator.clipboard.writeText(text);
    if (type === "link") {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } else {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    }
  };

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    onSendEmailInvite(email);
    setEmail("");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#4A3B52]/50 p-4 overscroll-contain">
      <div className="cartoon-card w-full max-w-md bg-[#FFFDF9] p-5 sm:p-6 animate-pop-in">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="text-2xl">💌</span>
            <h2 className="text-lg font-bold text-[#4A3B52]">ส่งคำเชิญเพื่อนเข้าทริป</h2>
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

        {/* Invite Link */}
        <div className="p-3.5 rounded-2xl bg-[#EEF7FF] border-2 border-[#BCE0FD] mb-3.5">
          <p className="text-xs font-bold text-[#075985] mb-1.5 flex items-center gap-1">
            <Link2 className="w-3.5 h-3.5" />
            ลิงก์คำเชิญ
          </p>
          <div className="flex gap-2">
            <input
              readOnly
              value={inviteUrl}
              className="flex-1 px-3 py-1.5 rounded-xl bg-white border border-[#BCE0FD] text-xs font-mono text-[#4A3B52]"
            />
            <button
              type="button"
              onClick={() => copyText(inviteUrl, "link")}
              className="cartoon-btn px-3 py-1.5 rounded-xl bg-[#7CC6FE] text-white text-xs font-bold border-2 border-[#3B9AE1] shadow-[0_2px_0_#3B9AE1] flex items-center gap-1 cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedLink ? "คัดลอกแล้ว" : "คัดลอก"}
            </button>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="text-[#5C4B66]">
              รหัสทริป:{" "}
              <strong className="font-mono bg-white px-2 py-0.5 rounded-lg border border-[#BCE0FD]">
                {trip.inviteCode}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => copyText(trip.inviteCode, "code")}
              className="text-[#075985] font-bold underline cursor-pointer"
            >
              {copiedCode ? "คัดลอกรหัสแล้ว!" : "คัดลอกรหัส"}
            </button>
          </div>
        </div>

        {/* Direct Email Invite */}
        <form
          onSubmit={handleInviteSubmit}
          className="p-3.5 rounded-2xl bg-[#FFF5FA] border-2 border-[#F5D0E2]"
        >
          <p className="text-xs font-bold text-[#9D2B54] mb-1.5 flex items-center gap-1">
            <Mail className="w-3.5 h-3.5" />
            เชิญด้วยอีเมล Google
          </p>
          <div className="flex gap-2">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="friend@gmail.com"
              className="flex-1 px-3 py-1.5 rounded-xl bg-white border-2 border-[#F0D9E8] text-xs focus:outline-none focus:border-[#FF8FAB]"
            />
            <button
              type="submit"
              className="cartoon-btn px-3.5 py-1.5 rounded-xl bg-[#FF8FAB] text-white text-xs font-bold border-2 border-[#E05780] shadow-[0_2px_0_#E05780] flex items-center gap-1 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              เชิญเลย
            </button>
          </div>

          {invites.length > 0 && (
            <div className="mt-3 space-y-1 max-h-28 overflow-y-auto">
              <p className="text-[11px] font-bold text-[#6E5A78]">อีเมลที่เชิญไปแล้ว:</p>
              {invites.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between text-[11px] bg-white px-2.5 py-1 rounded-lg border border-[#F0D9E8]"
                >
                  <span className="truncate">{inv.invitedEmail}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-bold ${
                      inv.status === "accepted"
                        ? "bg-[#DCFCE7] text-[#166534]"
                        : "bg-[#FFF3B0] text-[#92400E]"
                    }`}
                  >
                    {inv.status === "accepted" ? "เข้าร่วมแล้ว" : "รอตอบรับ"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
