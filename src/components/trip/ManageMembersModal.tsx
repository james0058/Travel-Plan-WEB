"use client";

import React, { useState } from "react";
import { Crown, Eye, ShieldCheck, Trash2, Users, X } from "lucide-react";
import type { Trip, TripMember, TripMemberRole } from "@/types/trip";

interface ManageMembersModalProps {
  trip: Trip;
  members: TripMember[];
  isOwner: boolean;
  onClose: () => void;
  onChangeRole: (memberId: string, role: TripMemberRole) => void;
  onRemoveMember: (memberId: string) => void;
}

const ROLE_LABELS: Record<
  TripMemberRole,
  { label: string; bg: string; text: string }
> = {
  owner: { label: "หัวหน้าทริป", bg: "bg-[#FFF3B0]", text: "text-[#7A4E00]" },
  co_owner: { label: "ผู้ช่วยหัวหน้า", bg: "bg-[#EDE2FF]", text: "text-[#5B328A]" },
  member: { label: "แก้ไขได้", bg: "bg-[#FFE3EC]", text: "text-[#9D2B54]" },
  viewer: { label: "ดูอย่างเดียว", bg: "bg-[#E2E8F0]", text: "text-[#334155]" },
};

export default function ManageMembersModal({
  trip,
  members,
  isOwner,
  onClose,
  onChangeRole,
  onRemoveMember,
}: ManageMembersModalProps) {
  const [confirmState, setConfirmState] = useState<{
    memberId: string;
    type: "transfer" | "remove";
  } | null>(null);

  const sortedMembers = [...members].sort((a, b) => {
    const order: Record<TripMemberRole, number> = {
      owner: 0,
      co_owner: 1,
      member: 2,
      viewer: 3,
    };
    return (order[a.role] ?? 9) - (order[b.role] ?? 9);
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#4A3B52]/50 p-4 overscroll-contain">
      <div className="cartoon-card w-full max-w-xl bg-[#FFFDF9] p-5 sm:p-6 max-h-[90vh] overflow-y-auto overscroll-contain animate-pop-in space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-2xl bg-[#EDE2FF] text-[#5B328A] flex items-center justify-center">
              <Users className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-[#4A3B52]">
                จัดการสิทธิ์สมาชิก
              </h2>
              <p className="text-xs text-[#7D6B88] truncate max-w-[260px]">
                {trip.title}
              </p>
            </div>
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

        <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
          <span className="px-2.5 py-1 rounded-full bg-[#FFF3B0] text-[#7A4E00] inline-flex items-center gap-1">
            <Crown className="w-3 h-3" /> หัวหน้า: จัดการทั้งหมด
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[#EDE2FF] text-[#5B328A] inline-flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" /> ผู้ช่วย: อนุมัติคำขอ &amp; แก้ไข
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[#FFE3EC] text-[#9D2B54]">
            แก้ไขได้: เพิ่ม/แก้แพลน
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[#E2E8F0] text-[#334155] inline-flex items-center gap-1">
            <Eye className="w-3 h-3" /> ดูอย่างเดียว: ดู &amp; โหวต
          </span>
        </div>

        <div className="space-y-2.5">
          {sortedMembers.map((m) => {
            const roleMeta = ROLE_LABELS[m.role] || ROLE_LABELS.member;
            const canEditTarget =
              m.role !== "owner" && (isOwner || m.role !== "co_owner");
            const isConfirmingTransfer =
              confirmState?.memberId === m.id &&
              confirmState.type === "transfer";
            const isConfirmingRemove =
              confirmState?.memberId === m.id && confirmState.type === "remove";

            return (
              <div
                key={m.id}
                className="p-3 rounded-2xl bg-white border-2 border-[#F0E2EC] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={m.profile.avatarUrl}
                    alt={m.profile.displayName}
                    className="w-9 h-9 rounded-full border-2 border-[#FFD6E8] shrink-0 object-cover"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-xs sm:text-sm font-extrabold text-[#4A3B52] truncate">
                        {m.profile.displayName}
                      </p>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${roleMeta.bg} ${roleMeta.text}`}
                      >
                        {roleMeta.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#7D6B88] truncate">
                      {m.profile.email}
                    </p>
                  </div>
                </div>

                {canEditTarget ? (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <select
                      value={m.role}
                      onChange={(e) =>
                        onChangeRole(m.id, e.target.value as TripMemberRole)
                      }
                      className="px-2.5 py-1.5 rounded-xl border-2 border-[#E8D5E5] bg-[#FFF9F0] text-xs font-bold text-[#4A3B52]"
                    >
                      {isOwner && (
                        <option value="co_owner">ผู้ช่วยหัวหน้า</option>
                      )}
                      <option value="member">แก้ไขได้</option>
                      <option value="viewer">ดูอย่างเดียว</option>
                    </select>

                    {isOwner &&
                      (isConfirmingTransfer ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onChangeRole(m.id, "owner");
                              setConfirmState(null);
                            }}
                            className="px-2.5 py-1 rounded-xl bg-[#F59E0B] text-white text-[11px] font-bold cursor-pointer"
                          >
                            ยืนยันโอน
                          </button>
                          <button
                            type="button"
                            data-ui-sound="cancel"
                            onClick={() => setConfirmState(null)}
                            className="cartoon-btn px-2.5 py-1 rounded-xl bg-[#FFF9FC] hover:bg-[#F8EDFF] border border-[#E5D4FF] text-[#6E5A78] text-[11px] font-bold cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              memberId: m.id,
                              type: "transfer",
                            })
                          }
                          title="โอนหัวหน้าทริป"
                          className="p-1.5 rounded-xl bg-[#FFF3B0] text-[#7A4E00] border border-[#FFD166] cursor-pointer"
                        >
                          <Crown className="w-3.5 h-3.5" />
                        </button>
                      ))}

                    {isConfirmingRemove ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onRemoveMember(m.id);
                            setConfirmState(null);
                          }}
                          className="px-2.5 py-1 rounded-xl bg-[#FF5D8F] text-white text-[11px] font-bold cursor-pointer"
                        >
                          ยืนยันลบ
                        </button>
                        <button
                          type="button"
                          data-ui-sound="cancel"
                          onClick={() => setConfirmState(null)}
                          className="cartoon-btn px-2.5 py-1 rounded-xl bg-[#FFF9FC] hover:bg-[#F8EDFF] border border-[#E5D4FF] text-[#6E5A78] text-[11px] font-bold cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({ memberId: m.id, type: "remove" })
                        }
                        title="นำออกจากทริป"
                        className="p-1.5 rounded-xl bg-[#FFE3EC] text-[#9D2B54] border border-[#FF8FAB] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ) : m.role === "owner" ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF3B0] text-[#7A4E00] text-[11px] font-extrabold shrink-0">
                    <Crown className="w-3.5 h-3.5" />
                    หัวหน้าทริป
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
