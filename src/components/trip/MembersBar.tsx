"use client";

import React, { useState } from "react";
import confetti from "canvas-confetti";
import { Check, Crown, Eye, Settings, ShieldCheck, UserCheck, UserPlus, Users, X } from "lucide-react";
import { useTheme } from "@/lib/theme/theme-provider";
import type { TripMember, TripRequest, UserProfile } from "@/types/trip";

interface MembersBarProps {
  members: TripMember[];
  requests: TripRequest[];
  currentUser: UserProfile;
  isOwner: boolean;
  isMember: boolean;
  canInvite?: boolean;
  canApproveRequests?: boolean;
  canManageMembers?: boolean;
  onOpenInvite: () => void;
  onOpenManageMembers?: () => void;
  onRespondRequest: (requestId: string, decision: "approved" | "rejected") => void;
  onSendJoinRequest: () => void;
}

export default function MembersBar({
  members,
  requests,
  currentUser,
  isOwner,
  isMember,
  canInvite = isMember,
  canApproveRequests = isOwner,
  canManageMembers = isOwner,
  onOpenInvite,
  onOpenManageMembers,
  onRespondRequest,
  onSendJoinRequest,
}: MembersBarProps) {
  const { isDark } = useTheme();
  const [showRequests, setShowRequests] = useState(true);
  const pendingRequests = requests.filter((r) => r.status === "pending");
  const myPending = pendingRequests.some((r) => r.userId === currentUser.id);

  const handleApprove = (id: string) => {
    onRespondRequest(id, "approved");
    confetti({
      particleCount: 45,
      spread: 55,
      origin: { y: 0.35 },
      colors: ["#FF8FAB", "#7CC6FE", "#FFD166", "#B185DB"],
    });
  };

  return (
    <div
      className={
        isDark
          ? "rounded-2xl bg-[#13161D] border border-white/[0.08] px-4 py-2.5"
          : "cartoon-card p-3 sm:p-4 bg-white/95"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Member Avatars */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#6E5A78] bg-[#EDE2FF] px-2.5 py-1.5 rounded-full">
            <Users className="w-3.5 h-3.5 text-[#7E3AF2]" />
            <span>สมาชิก ({members.length})</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {members.map((m) => {
              const pillStyle =
                m.role === "owner"
                  ? "bg-[#FFF3B0]/70 border-[#FFD166] text-[#7A4E00]"
                  : m.role === "co_owner"
                  ? "bg-[#EDE2FF] border-[#B185DB] text-[#5B328A]"
                  : m.role === "viewer"
                  ? "bg-[#F1F5F9] border-[#CBD5E1] text-[#334155]"
                  : "bg-[#FFF6FA] border-[#FFD6E8] text-[#4A3B52]";

              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={!canManageMembers || !onOpenManageMembers}
                  onClick={() => canManageMembers && onOpenManageMembers?.()}
                  title={canManageMembers ? "จัดการสิทธิ์สมาชิก" : undefined}
                  className={`flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full border-2 text-xs font-bold ${pillStyle} ${
                    canManageMembers ? "cursor-pointer hover:brightness-95" : "cursor-default"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={m.profile.avatarUrl}
                    alt={m.profile.displayName}
                    className="w-6 h-6 rounded-full border border-white bg-white object-cover"
                  />
                  <span className="max-w-[120px] truncate">{m.profile.displayName}</span>
                  {m.role === "owner" && (
                    <Crown className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                  )}
                  {m.role === "co_owner" && (
                    <ShieldCheck className="w-3.5 h-3.5 text-[#7E3AF2] shrink-0" />
                  )}
                  {m.role === "viewer" && (
                    <Eye className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Actions: Pending Requests toggle + Invite Button / Request Button */}
        <div className="flex flex-wrap items-center gap-2">
          {pendingRequests.length > 0 && (
            <button
              type="button"
              onClick={() => setShowRequests((v) => !v)}
              className="cartoon-btn px-3 py-1.5 rounded-full bg-[#FFE3EC] text-[#9D2B54] border-2 border-[#FF8FAB] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <span className="w-2 h-2 rounded-full bg-[#FF477E] animate-ping" />
              คำขอเข้าทริป ({pendingRequests.length})
            </button>
          )}

          {canManageMembers && onOpenManageMembers && (
            <button
              type="button"
              onClick={onOpenManageMembers}
              className="cartoon-btn px-3 py-1.5 rounded-full bg-[#EDE2FF] text-[#5B328A] border-2 border-[#B185DB] shadow-[0_3px_0_#B185DB] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              จัดการสิทธิ์
            </button>
          )}

          {isMember ? (
            canInvite ? (
              <button
                type="button"
                onClick={onOpenInvite}
                className="cartoon-btn px-3.5 py-1.5 rounded-full bg-[#7CC6FE] text-white border-2 border-[#3B9AE1] shadow-[0_3px_0_#3B9AE1] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                ส่งคำเชิญ
              </button>
            ) : (
              <span className="px-3 py-1.5 rounded-full bg-[#F1F5F9] text-[#334155] border-2 border-[#CBD5E1] text-xs font-bold flex items-center gap-1">
                <Eye className="w-3.5 h-3.5" />
                ดูอย่างเดียว
              </span>
            )
          ) : myPending ? (
            <span className="px-3.5 py-1.5 rounded-full bg-[#FFF3B0] text-[#92400E] border-2 border-[#FFD166] text-xs font-bold">
              ⏳ รอการอนุมัติ
            </span>
          ) : (
            <button
              type="button"
              onClick={onSendJoinRequest}
              className="cartoon-btn px-4 py-1.5 rounded-full bg-[#FF8FAB] text-white border-2 border-[#E05780] shadow-[0_3px_0_#E05780] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              Request ขอเข้าทริป
            </button>
          )}
        </div>
      </div>

      {/* Expandable Pending Requests List */}
      {showRequests && pendingRequests.length > 0 && (
        <div className="mt-3 pt-3 border-t-2 border-dashed border-[#F5D0E2]">
          <p className="text-xs font-bold text-[#9D2B54] mb-2">
            💌 คำขอเข้าทริป ({pendingRequests.length})
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {pendingRequests.map((req) => (
              <div
                key={req.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#FFF6FA] border-2 border-[#FFD6E8]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={req.profile.avatarUrl}
                    alt={req.profile.displayName}
                    className="w-8 h-8 rounded-full border-2 border-white shrink-0 bg-white"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#4A3B52] truncate">
                      {req.profile.displayName}
                    </p>
                    <p className="text-[11px] text-[#6E5A78] truncate">
                      {req.message || "ขอร่วมทริปด้วยคนน้า"}
                    </p>
                  </div>
                </div>

                {canApproveRequests ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleApprove(req.id)}
                      title="อนุมัติเข้าทริป"
                      className="cartoon-btn p-1.5 rounded-xl bg-[#4ADE80] text-white border border-[#16A34A] cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      data-ui-sound="cancel"
                      onClick={() => onRespondRequest(req.id, "rejected")}
                      title="ปฏิเสธ"
                      className="cartoon-btn p-1.5 rounded-xl bg-[#FDA4AF] text-[#881337] border border-[#F43F5E] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FFF3B0] text-[#92400E] shrink-0">
                    รออนุมัติ
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
