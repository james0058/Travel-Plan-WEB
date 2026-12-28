"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ThemedIcon, { type ThemedIconName } from "@/components/ui/ThemedIcon";
import { PlaceIcon } from "@/components/ui/PlaceIcon";
import { useTheme } from "@/lib/theme/theme-provider";
import PlaceDetailModal from "@/components/trip/PlaceDetailModal";
import ConfirmDeleteModal from "@/components/ui/ConfirmDeleteModal";
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  ExternalLink,
  Heart,
  MapPin,
  Plus,
  QrCode,
  Sparkles,
  Square,
  Trash2,
  Wallet,
} from "lucide-react";
import { BrownBearIcon, SparkleDecor } from "@/components/cartoon/Mascots";
import {
  getCanonicalTopicLabel,
  getPlaceExtraEntries,
} from "@/lib/constants/place-extra-topics";
import { formatTripDayDate } from "@/lib/utils/trip-dates";
import TripPhotosTab from "@/components/photos/TripPhotosTab";
import TripRecapOverlay from "@/components/photos/TripRecapOverlay";
import CoverImagePicker from "@/components/trip/CoverImagePicker";
import DateRangePicker from "@/components/trip/DateRangePicker";
import { ExpenseModal } from "@/components/trip/ExpenseModal";
import ExpenseDetailModal from "@/components/trip/ExpenseDetailModal";
import {
  MemberExpenseDetailModal,
  type BudgetSummaryView,
  type MemberSpentEntry,
  type MemberUnpaidEntry,
} from "@/components/trip/MemberExpenseDetailModal";
import { PayExpenseModal } from "@/components/trip/PayExpenseModal";
import { PLACE_CATEGORIES } from "@/lib/constants/categories";
import {
  getThaiBank,
  PromptPayCartoonLogo,
  ThaiBankCartoonLogo,
} from "@/lib/constants/thai-banks";
import { safeDecodeText } from "@/lib/utils/decode-text";
import { buildGoogleMapsPinUrl, getPlacePhotoSrc } from "@/lib/utils/maps-url";
import {
  getExpenseMemberShare,
  getExpenseOwedCount,
  getExpenseShareMap,
  isExpenseMemberSettled,
} from "@/lib/utils/expense-math";
import { computeTripScoreboard } from "@/lib/utils/trip-scoreboard";
import type {
  PackingItem,
  Place,
  Trip,
  TripExpense,
  TripMember,
  TripPhoto,
  UserProfile,
} from "@/types/trip";

interface TripRightPanelProps {
  trip: Trip;
  dayCount: number;
  places: Place[];
  members: TripMember[];
  expenses: TripExpense[];
  packingItems: PackingItem[];
  currentUser: UserProfile;
  googleClientId: string;
  isMember: boolean;
  isOwner?: boolean;
  selectedPlaceId: string | null;
  onSelectPlace: (id: string) => void;
  onOpenAddPlace: () => void;
  onOpenDeleteTrip?: () => void;
  onEditPlace: (place: Place) => void;
  onDeletePlace: (placeId: string) => void;
  onToggleVote: (placeId: string) => void;
  onMovePlaceToDay: (placeId: string, day: number | null) => void;
  onUpdatePlace: (placeId: string, patch: Partial<Place>) => void;
  onAddExpense: (exp: Omit<TripExpense, "id" | "createdAt">) => void;
  onUpdateExpense: (id: string, patch: Partial<TripExpense>) => void;
  onToggleExpenseSettled: (expenseId: string, userId: string) => void;
  onDeleteExpense: (id: string) => void;
  onAddPacking: (item: Omit<PackingItem, "id" | "createdBy">) => void;
  onTogglePacking: (id: string) => void;
  onDeletePacking: (id: string) => void;
  onUpdateTrip: (patch: Partial<Trip>) => void;
}

type SubTab = "timeline" | "wishlist" | "photos" | "budget" | "packing" | "info";

export default function TripRightPanel({
  trip,
  dayCount,
  places,
  members,
  expenses,
  packingItems,
  currentUser,
  googleClientId,
  isMember,
  isOwner = false,
  selectedPlaceId,
  onSelectPlace,
  onOpenAddPlace,
  onOpenDeleteTrip,
  onEditPlace,
  onDeletePlace,
  onToggleVote,
  onMovePlaceToDay,
  onUpdatePlace,
  onAddExpense,
  onUpdateExpense,
  onToggleExpenseSettled,
  onDeleteExpense,
  onAddPacking,
  onTogglePacking,
  onDeletePacking,
  onUpdateTrip,
}: TripRightPanelProps) {
  const [tab, setTab] = useState<SubTab>("timeline");
  const [activeDayFilter, setActiveDayFilter] = useState<number | "all">("all");
  const [photos, setPhotos] = useState<TripPhoto[]>([]);
  const [showRecapModal, setShowRecapModal] = useState(false);
  const [detailPlaceId, setDetailPlaceId] = useState<string | null>(null);
  const detailPlace = useMemo(
    () => (detailPlaceId ? places.find((p) => p.id === detailPlaceId) ?? null : null),
    [places, detailPlaceId]
  );
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    fetch(
      `/api/photos?tripId=${encodeURIComponent(trip.id)}&userId=${encodeURIComponent(currentUser.id)}`,
      { cache: "no-store" }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { photos?: TripPhoto[] } | null) => {
        if (!active || !data || !Array.isArray(data.photos)) return;
        setPhotos(data.photos);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUser.id, trip.id]);

  const visiblePhotoCount = useMemo(
    () => photos.filter((p) => !p.isHidden).length,
    [photos]
  );

  const patchPhotoFromRecap = async (
    photoId: string,
    payload: Record<string, unknown>
  ) => {
    const res = await fetch("/api/photos", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ photoId, userId: currentUser.id, ...payload }),
    });
    if (res.ok) {
      const data = (await res.json()) as { photo?: TripPhoto };
      if (data.photo) {
        setPhotos((prev) =>
          prev.map((p) => (p.id === photoId ? data.photo! : p))
        );
      }
    }
  };

  const deletePhotoFromRecap = async (photoId: string) => {
    const res = await fetch(
      `/api/photos?photoId=${encodeURIComponent(photoId)}&userId=${encodeURIComponent(currentUser.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    }
  };

  // Budget modal state
  const { isDark } = useTheme();
  const tabBarRef = useRef<HTMLDivElement | null>(null);
  const [tabScrollState, setTabScrollState] = useState({ left: false, right: false });

  const updateTabScroll = useCallback(() => {
    const el = tabBarRef.current;
    if (!el) return;
    setTabScrollState({
      left: el.scrollLeft > 4,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
    });
  }, []);

  useEffect(() => {
    if (!isDark) return;
    updateTabScroll();
    const el = tabBarRef.current;
    const ro = typeof ResizeObserver !== "undefined" && el ? new ResizeObserver(updateTabScroll) : null;
    if (el && ro) ro.observe(el);
    window.addEventListener("resize", updateTabScroll);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", updateTabScroll);
    };
  }, [isDark, updateTabScroll]);

  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState<TripExpense | null>(null);
  const [payingExpenseId, setPayingExpenseId] = useState<string | null>(null);
  const [payingFocusUserId, setPayingFocusUserId] = useState<string | undefined>(
    undefined
  );
  const [detailExpenseId, setDetailExpenseId] = useState<string | null>(null);
  const [showScoreRules, setShowScoreRules] = useState(false);
  const [showPhotoUpload, setShowPhotoUpload] = useState(false);
  const [showPackingForm, setShowPackingForm] = useState(false);
  const packInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    title: string;
    description: string;
    onConfirm: () => void;
  } | null>(null);
  const detailExpense = useMemo(
    () =>
      detailExpenseId
        ? expenses.find((e) => e.id === detailExpenseId) ?? null
        : null,
    [expenses, detailExpenseId]
  );
  const [budgetView, setBudgetView] = useState<BudgetSummaryView>("spent");
  const [detailMemberId, setDetailMemberId] = useState<string | null>(null);

  // Packing form state
  const [packTitle, setPackTitle] = useState("");
  const [packCat, setPackCat] = useState<PackingItem["category"]>("shared");

  // Trip Info edit state
  const [editTitle, setEditTitle] = useState(trip.title);
  const [editDesc, setEditDesc] = useState(trip.description);
  const [editStart, setEditStart] = useState(trip.startDate);
  const [editEnd, setEditEnd] = useState(trip.endDate);
  const [editGif, setEditGif] = useState(trip.coverGifUrl || "");
  const [savedNotice, setSavedNotice] = useState(false);

  const scheduledPlaces = useMemo(() => {
    return places
      .filter((p) => p.dayNumber !== null)
      .sort((a, b) => {
        if ((a.dayNumber || 0) !== (b.dayNumber || 0)) {
          return (a.dayNumber || 0) - (b.dayNumber || 0);
        }
        return (a.startTime || "99:99").localeCompare(b.startTime || "99:99");
      });
  }, [places]);

  const wishlistPlaces = useMemo(
    () => places.filter((p) => p.dayNumber === null),
    [places]
  );

  const daysArray = useMemo(
    () => Array.from({ length: Math.max(1, dayCount) }, (_, i) => i + 1),
    [dayCount]
  );

  // Compute Budget Totals, Per-Member Actual Paid & Unpaid Amounts + Itemized Breakdowns
  const budgetSummary = useMemo(() => {
    const total = expenses.reduce((sum, e) => sum + e.amount, 0);
    const spentByMember = new Map<string, number>();
    const owedByMember = new Map<string, number>();
    const spentEntriesByMember = new Map<string, MemberSpentEntry[]>();
    const unpaidEntriesByMember = new Map<string, MemberUnpaidEntry[]>();
    const memberNameById = new Map<string, string>(
      members.map((m) => [m.userId, m.profile.displayName])
    );

    const ensureList = <T,>(map: Map<string, T[]>, uid: string): T[] => {
      let arr = map.get(uid);
      if (!arr) {
        arr = [];
        map.set(uid, arr);
      }
      return arr;
    };

    for (const m of members) {
      spentByMember.set(m.userId, 0);
      owedByMember.set(m.userId, 0);
    }
    let unsettledTotal = 0;

    for (const exp of expenses) {
      const shares = getExpenseShareMap(exp);
      const payerName = memberNameById.get(exp.paidBy) || "เพื่อน";
      let reimbursedForExp = 0;

      for (const uid of exp.splitAmong) {
        if (uid === exp.paidBy) continue;
        const share = shares.get(uid) || 0;
        if (share <= 0) continue;

        if (isExpenseMemberSettled(exp, uid)) {
          reimbursedForExp += share;
          spentByMember.set(uid, (spentByMember.get(uid) || 0) + share);
          ensureList(spentEntriesByMember, uid).push({
            expense: exp,
            kind: "settled_share",
            grossAmount: share,
            reimbursedAmount: 0,
            netAmount: share,
            counterpartyName: payerName,
          });
        } else {
          unsettledTotal += share;
          owedByMember.set(uid, (owedByMember.get(uid) || 0) + share);
          ensureList(unpaidEntriesByMember, uid).push({
            expense: exp,
            amount: share,
            payerName,
          });
        }
      }

      const netPaidByPayer = Math.max(0, exp.amount - reimbursedForExp);
      spentByMember.set(
        exp.paidBy,
        (spentByMember.get(exp.paidBy) || 0) + netPaidByPayer
      );
      if (netPaidByPayer > 0 || exp.amount > 0) {
        ensureList(spentEntriesByMember, exp.paidBy).push({
          expense: exp,
          kind: "paid_upfront",
          grossAmount: exp.amount,
          reimbursedAmount: reimbursedForExp,
          netAmount: netPaidByPayer,
          counterpartyName: payerName,
        });
      }
    }

    return {
      total,
      unsettledTotal,
      spentByMember,
      owedByMember,
      spentEntriesByMember,
      unpaidEntriesByMember,
    };
  }, [expenses, members]);

  const payingExpense = payingExpenseId
    ? expenses.find((e) => e.id === payingExpenseId) || null
    : null;
  const detailMember = detailMemberId
    ? members.find((m) => m.userId === detailMemberId) || null
    : null;

  const tripScoreboard = useMemo(
    () => computeTripScoreboard(expenses, members, budgetSummary.spentByMember),
    [expenses, members, budgetSummary.spentByMember]
  );

  const visibleBudgetMembers = useMemo(() => {
    return members
      .map((m) => {
        const rawAmount =
          budgetView === "spent"
            ? budgetSummary.spentByMember.get(m.userId) || 0
            : budgetSummary.owedByMember.get(m.userId) || 0;
        return { member: m, amount: Math.round(rawAmount) };
      })
      .filter((entry) => entry.amount > 0);
  }, [budgetSummary, budgetView, members]);

  const packingDoneCount = packingItems.filter((i) => i.isChecked).length;

  const renderPlaceCard = (place: Place) => {
    const cat = PLACE_CATEGORIES[place.category];
    const voted = place.voterIds.includes(currentUser.id);
    const isSelected = selectedPlaceId === place.id;

    return (
      <div
        key={place.id}
        onClick={() => {
          onSelectPlace(place.id);
          setDetailPlaceId(place.id);
        }}
        className={`rounded-2xl p-3 border-2 transition-all cursor-pointer ${
          isSelected
            ? "bg-[#FFF5FA] border-[#FF8FAB] shadow-[0_4px_0_#FFD6E8]"
            : "bg-white border-[#F0E2EC] hover:border-[#FFB5CC]"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="relative w-11 h-11 shrink-0">
              <div
                style={{ backgroundColor: cat.bgHex, borderColor: cat.borderHex }}
                className="dark-cat-avatar w-11 h-11 rounded-2xl border-2 flex items-center justify-center text-xl overflow-hidden"
              >
                {!failedThumbIds[place.id] && getPlacePhotoSrc(place) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={getPlacePhotoSrc(place)}
                    alt={safeDecodeText(place.name)}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedThumbIds((prev) => ({ ...prev, [place.id]: true }))
                    }
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <PlaceIcon value={place.customEmoji} category={place.category} className="w-7 h-7" />
                )}
              </div>
              <span
                style={{ borderColor: cat.borderHex }}
                className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white border-[1.5px] flex items-center justify-center shadow-xs"
                title={cat.labelTh}
              >
                <PlaceIcon value={place.customEmoji} category={place.category} className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {place.startTime && (
                  isMember ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditPlace(place);
                      }}
                      title="แก้ไขช่วงเวลา"
                      className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#D6EEFF] hover:bg-[#BCE0FD] text-[#075985] px-2 py-0.5 rounded-full cursor-pointer"
                    >
                      <Clock className="w-3 h-3" />
                      {place.startTime}
                      {place.endTime ? ` - ${place.endTime}` : ""}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#D6EEFF] text-[#075985] px-2 py-0.5 rounded-full">
                      <Clock className="w-3 h-3" />
                      {place.startTime}
                      {place.endTime ? ` - ${place.endTime}` : ""}
                    </span>
                  )
                )}
                <span
                  style={{ backgroundColor: cat.bgHex, color: cat.textHex }}
                  className="dark-cat-pill text-[11px] font-bold px-2 py-0.5 rounded-full"
                >
                  {cat.labelTh}
                </span>
              </div>

              <h4 className="font-bold text-sm text-[#4A3B52] mt-1 truncate">
                {safeDecodeText(place.name)}
              </h4>

              <p className="text-[11px] text-[#6E5A78] flex items-center gap-1 mt-0.5">
                <MapPin className="w-3 h-3 text-[#FF8FAB] shrink-0" />
                <span className="truncate">
                  {place.provinceName || place.countryName}
                  {place.districtName ? ` • ${place.districtName}` : ""}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-ui-sound={voted ? "heart-off" : "heart-on"}
              onClick={(e) => {
                e.stopPropagation();
                onToggleVote(place.id);
              }}
              className={`cartoon-btn px-2 py-1 rounded-full border text-xs font-bold flex items-center gap-1 cursor-pointer ${
                voted
                  ? "bg-[#FFE3EC] border-[#FF8FAB] text-[#D6336C]"
                  : "bg-white border-[#E8D5E5] text-[#6E5A78]"
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${voted ? "fill-[#FF477E]" : ""}`} />
              {place.voterIds.length}
            </button>
            {isMember && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditPlace(place);
                  }}
                  className="p-1.5 rounded-xl bg-[#FFF3B0] text-[#92400E] hover:brightness-95 cursor-pointer"
                  title="แก้ไข"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPendingDelete({
                      title: "ลบสถานที่?",
                      description: `คุณต้องการลบสถานที่ "${safeDecodeText(place.name)}" ออกจากทริปใช่ไหม?`,
                      onConfirm: () => onDeletePlace(place.id),
                    });
                  }}
                  className="p-1.5 rounded-xl bg-[#FFE3EC] text-[#9D2B54] hover:brightness-95 cursor-pointer"
                  title="ลบ"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {place.description && (
          <p className="text-xs text-[#5C4B66] mt-2 bg-[#FFF9F0] px-2.5 py-1.5 rounded-xl border border-[#F5E6D3]">
            {place.description}
          </p>
        )}

        {place.extraInfo && place.extraInfo.length > 0 ? (
          <div className="mt-2 space-y-0.5">
            {place.extraInfo.map((item) => {
              const label = getCanonicalTopicLabel(item.topicKey, item.label);
              const entries = getPlaceExtraEntries(item);
              const imgCount = item.imageUrls?.length || 0;
              if (entries.length === 0 && imgCount === 0) return null;
              if (entries.length <= 1) {
                const entry = entries[0];
                return (
                  <div
                    key={item.id}
                    className="text-[11px] leading-relaxed text-[#4A3B52] flex flex-wrap items-baseline gap-1"
                  >
                    <span className="font-extrabold text-[#5B328A]">
                      {label} :
                    </span>
                    {entry?.text ? (
                      <span className="font-semibold text-[#4A3B52] break-words">
                        {entry.text}
                      </span>
                    ) : null}
                    {entry?.url && (
                      <a
                        href={entry.url}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#7E3AF2] underline hover:brightness-95"
                      >
                        เปิดลิงก์
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                    {imgCount > 0 && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#FFF0F6] border border-[#FFD6E8] text-[10px] font-extrabold text-[#9D2B54]">
                        📷 {imgCount}
                      </span>
                    )}
                  </div>
                );
              }
              return (
                <div
                  key={item.id}
                  className="text-[11px] leading-relaxed text-[#4A3B52] space-y-0.5"
                >
                  <div className="font-extrabold text-[#5B328A]">{label} :</div>
                  <div className="pl-2.5 space-y-0.5">
                    {entries.map((entry, idx) => (
                      <div
                        key={entry.id}
                        className="flex flex-wrap items-baseline gap-1"
                      >
                        <span className="text-[#9A85A8]">•</span>
                        {entry.text ? (
                          <span className="font-semibold text-[#4A3B52] break-words">
                            {entry.text}
                          </span>
                        ) : null}
                        {entry.url && (
                          <a
                            href={entry.url}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#7E3AF2] underline hover:brightness-95"
                          >
                            {entry.text ? "เปิดลิงก์" : `เปิดลิงก์ ${idx + 1}`}
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          place.attachmentUrls &&
          place.attachmentUrls.length > 0 && (
            <a
              href={place.attachmentUrls[0]}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7E3AF2] underline mt-1.5"
            >
              📎 ดูรูป/ตั๋วที่แนบไว้
            </a>
          )
        )}

        {/* Footer: Added By + Maps Link + Quick Day Switch */}
        <div className="mt-2.5 pt-2 border-t border-dashed border-[#F0E2EC] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={place.addedBy.avatarUrl}
              alt={place.addedBy.displayName}
              className="w-5 h-5 rounded-full border border-[#FFD6E8] bg-white"
            />
            <span className="text-[11px] text-[#6E5A78]">
              เพิ่มโดย <strong className="text-[#4A3B52]">{place.addedBy.displayName}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isMember && (
              <select
                value={place.dayNumber === null ? "wishlist" : String(place.dayNumber)}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) =>
                  onMovePlaceToDay(
                    place.id,
                    e.target.value === "wishlist" ? null : Number(e.target.value)
                  )
                }
                className="text-[11px] font-bold bg-[#EDE2FF] text-[#5B328A] px-2 py-0.5 rounded-lg border border-[#D8BFFF]"
              >
                <option value="wishlist">📌 รอลงแพลน</option>
                {daysArray.map((d) => {
                  const dateStr = formatTripDayDate(trip.startDate, d, {
                    withWeekday: true,
                  });
                  return (
                    <option key={d} value={String(d)}>
                      Day {d}
                      {dateStr ? ` · ${dateStr}` : ""}
                    </option>
                  );
                })}
              </select>
            )}
            <a
              href={buildGoogleMapsPinUrl(place)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#075985] bg-[#D6EEFF] px-2 py-0.5 rounded-lg hover:brightness-95"
            >
              Google Maps
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    );
  };

  const myUnpaidCount = expenses.filter(
    (exp) =>
      exp.splitAmong?.includes(currentUser.id) &&
      !isExpenseMemberSettled(exp, currentUser.id) &&
      getExpenseMemberShare(exp, currentUser.id) > 0
  ).length;

  return (
    <div className="cartoon-card p-3 sm:p-4 flex flex-col h-full bg-white/95">
      {/* Top Sub-tabs + Add Place CTA */}
      <div
        className={
          isDark
            ? "flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-2.5 mb-3"
            : "flex flex-wrap items-center justify-between gap-2 mb-3"
        }
      >
        <div className={isDark ? "relative flex-1 min-w-0" : "contents"}>
          {isDark && tabScrollState.left && (
            <div className="absolute left-0 inset-y-0 z-10 flex items-center pr-4 bg-gradient-to-r from-[#14171E] via-[#14171E]/90 to-transparent pointer-events-none">
              <button
                type="button"
                aria-label="เลื่อนแท็บไปทางซ้าย"
                onClick={() => tabBarRef.current?.scrollBy({ left: -180, behavior: "smooth" })}
                className="pointer-events-auto w-6 h-6 rounded-full bg-[#242832] hover:bg-[#323746] border border-white/20 text-[#E5E7EB] flex items-center justify-center shadow cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <div
            ref={tabBarRef}
            onScroll={isDark ? updateTabScroll : undefined}
            className={
              isDark
                ? "flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                : "flex flex-wrap items-center gap-1.5"
            }
          >
            {[
              { id: "timeline" as SubTab, label: `แพลน (${scheduledPlaces.length})`, iconName: "tab-plan" as ThemedIconName },
              { id: "wishlist" as SubTab, label: `รอลงแพลน (${wishlistPlaces.length})`, iconName: "pin-pending" as ThemedIconName },
              { id: "photos" as SubTab, label: `รูปภาพ (${visiblePhotoCount})`, iconName: "tab-photos" as ThemedIconName },
              {
                id: "budget" as SubTab,
                iconName: "tab-budget" as ThemedIconName,
                label:
                  myUnpaidCount > 0
                    ? `งบ & หารบิล (ค้าง ${myUnpaidCount})`
                    : `งบ & หารบิล (${expenses.length})`,
              },
              { id: "packing" as SubTab, label: `กระเป๋า (${packingDoneCount}/${packingItems.length})`, iconName: "tab-packing" as ThemedIconName },
              { id: "info" as SubTab, label: "รายละเอียด", iconName: "tab-info" as ThemedIconName },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={(e) => {
                  if (item.id === "info") {
                    setEditTitle(trip.title);
                    setEditDesc(trip.description);
                    setEditStart(trip.startDate);
                    setEditEnd(trip.endDate);
                    setEditGif(trip.coverGifUrl || "");
                  }
                  setTab(item.id);
                  if (isDark) {
                    e.currentTarget.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
                  }
                }}
                className={
                  isDark
                    ? `px-2.5 py-1.5 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 shrink-0 border-b-2 transition ${
                        tab === item.id
                          ? "text-white border-white"
                          : "text-[#71717A] hover:text-[#D4D4D8] border-transparent"
                      }`
                    : `cartoon-btn px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold border-2 cursor-pointer inline-flex items-center gap-1 ${
                        tab === item.id
                          ? "bg-[#B185DB] text-white border-[#8A56C2] shadow-[0_3px_0_#8A56C2]"
                          : "bg-[#FFF9F0] text-[#5C4B66] border-[#EDE2FF] hover:bg-[#F7F0FF]"
                      }`
                }
              >
                <ThemedIcon name={item.iconName} className="w-4 h-4 object-contain inline-block shrink-0" />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
          {isDark && tabScrollState.right && (
            <div className="absolute right-0 inset-y-0 z-10 flex items-center pl-4 bg-gradient-to-l from-[#14171E] via-[#14171E]/90 to-transparent pointer-events-none">
              <button
                type="button"
                aria-label="เลื่อนแท็บไปทางขวา"
                onClick={() => tabBarRef.current?.scrollBy({ left: 180, behavior: "smooth" })}
                className="pointer-events-auto w-6 h-6 rounded-full bg-[#242832] hover:bg-[#323746] border border-white/20 text-[#E5E7EB] flex items-center justify-center shadow cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {isMember && tab !== "info" && (() => {
          const ctaConfig =
            tab === "photos"
              ? { label: "อัปโหลดรูป", onClick: () => setShowPhotoUpload(true) }
              : tab === "budget"
                ? {
                    label: "เพิ่มบิลใหม่",
                    onClick: () => {
                      setEditingExpense(null);
                      setShowExpenseModal(true);
                    },
                  }
                : tab === "packing"
                  ? {
                      label: "เพิ่มของในกระเป๋า",
                      onClick: () => {
                        setShowPackingForm(true);
                        window.setTimeout(() => packInputRef.current?.focus(), 30);
                      },
                    }
                  : { label: "เพิ่มสถานที่", onClick: onOpenAddPlace };
          return (
            <button
              type="button"
              data-ui-sound="add"
              onClick={ctaConfig.onClick}
              className="cartoon-btn px-3.5 py-1.5 rounded-full bg-[#FF8FAB] text-white text-xs sm:text-sm font-bold border-2 border-[#E05780] shadow-[0_3px_0_#E05780] flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              {ctaConfig.label}
            </button>
          );
        })()}
      </div>

      {/* TAB 1: TIMELINE */}
      {tab === "timeline" && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-2">
            <button
              type="button"
              onClick={() => setActiveDayFilter("all")}
              className={`dark-btn-sheen px-3 py-1 rounded-full text-xs font-bold border shrink-0 cursor-pointer ${
                activeDayFilter === "all"
                  ? "bg-[#FFD166] text-[#6B4400] border-[#F59E0B]"
                  : "bg-white text-[#6E5A78] border-[#EFE2EC]"
              }`}
            >
              ทุกวัน
            </button>
            {daysArray.map((d) => {
              const shortDate = formatTripDayDate(trip.startDate, d);
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setActiveDayFilter(d)}
                  className={`dark-btn-sheen px-3 py-1 rounded-full text-xs font-bold border shrink-0 cursor-pointer ${
                    activeDayFilter === d
                      ? "bg-[#FFD166] text-[#6B4400] border-[#F59E0B]"
                      : "bg-white text-[#6E5A78] border-[#EFE2EC]"
                  }`}
                >
                  Day {d}
                  {shortDate ? (
                    <span className="ml-1 opacity-80 font-semibold">· {shortDate}</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="space-y-4 overflow-y-auto pr-1 flex-1 max-h-[540px]">
            {daysArray
              .filter((d) => activeDayFilter === "all" || activeDayFilter === d)
              .map((day) => {
                const dayPlaces = scheduledPlaces.filter((p) => p.dayNumber === day);
                const fullDate = formatTripDayDate(trip.startDate, day, {
                  withWeekday: true,
                  withYear: true,
                });
                const shortDate = formatTripDayDate(trip.startDate, day);
                return (
                  <div key={day} className="space-y-2">
                    {isDark ? (
                      <div className="flex items-center gap-3 pt-1">
                        <span className="text-[11px] font-bold tracking-wider uppercase text-[#E5E7EB] shrink-0">
                          DAY {String(day).padStart(2, "0")}
                          {fullDate ? ` · ${fullDate}` : ""}
                        </span>
                        <div className="flex-1 h-px bg-white/[0.08]" />
                        <span className="text-[11px] text-[#71717A] shrink-0">
                          {dayPlaces.length} สถานที่
                        </span>
                      </div>
                    ) : (
                    <div className="flex items-center justify-between bg-[#FFF3B0]/65 px-3 py-1.5 rounded-xl border border-[#FFD166]">
                      <span className="text-xs font-bold text-[#7A4E00] flex items-center gap-1.5 flex-wrap">
                        <ThemedIcon name="day-sun" className="w-5 h-5 object-contain shrink-0" />
                        <span>Day {day}</span>
                        {fullDate && (
                          <span className="px-2 py-0.5 rounded-full bg-white/85 border border-[#FFD166]/80 text-[11px] font-extrabold text-[#92400E]">
                            {fullDate}
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] font-semibold text-[#92400E]">
                        {dayPlaces.length} สถานที่
                      </span>
                    </div>
                    )}
                    {dayPlaces.length === 0 ? (
                      <div className="text-center py-4 rounded-2xl border-2 border-dashed border-[#F0D9E8] text-xs text-[#8C7A96]">
                        ยังไม่มีสถานที่ใน Day {day}
                        {shortDate ? ` (${shortDate})` : ""}
                      </div>
                    ) : (
                      <div className="space-y-2.5">{dayPlaces.map(renderPlaceCard)}</div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* TAB 2: WISHLIST */}
      {tab === "wishlist" && (
        <div className="space-y-2.5 overflow-y-auto pr-1 max-h-[540px]">
          {wishlistPlaces.length === 0 ? (
            <div className="text-center py-10 text-xs text-[#8C7A96]">
              <ThemedIcon name="pin-pending" className="w-10 h-10 mx-auto mb-2 object-contain" />
              ยังไม่มีสถานที่รอลงแพลน
            </div>
          ) : (
            wishlistPlaces.map(renderPlaceCard)
          )}
        </div>
      )}

      {/* TAB 3: BUDGET & SPLIT */}
      {tab === "budget" && (
        <div className="space-y-3 overflow-y-auto pr-1 max-h-[540px]">
          <div
            className={`p-3.5 rounded-2xl border-2 space-y-2.5 transition-all duration-300 relative overflow-hidden ${
              budgetView === "spent"
                ? "bg-gradient-to-br from-[#FFF8EF] via-[#FDECD8] to-[#FFE7D6] border-[#C88A56] shadow-[0_4px_0_#D8A97C]"
                : "bg-gradient-to-br from-[#FFF3EE] via-[#FCE4DA] to-[#FFE1EB] border-[#B67B52] shadow-[0_4px_0_#C89068]"
            }`}
          >
            {/* Top row: headline + brown-bear switch + add bill */}
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#7A4B2C] flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-[#A46838]" />
                  <span>
                    {budgetView === "spent"
                      ? "ยอดใช้จ่ายรวมทั้งทริป"
                      : "ยอดค้างจ่ายรวมทั้งทริป"}
                  </span>
                  <SparkleDecor className="w-4 h-4" />
                </p>
                <div className="flex items-baseline gap-2 flex-wrap">
                  <p className="text-2xl font-extrabold text-[#5C361B]">
                    {(budgetView === "spent"
                      ? budgetSummary.total
                      : Math.round(budgetSummary.unsettledTotal)
                    ).toLocaleString()}{" "}
                    {trip.currency}
                  </p>
                  {budgetSummary.unsettledTotal > 0 ? (
                    <span className="px-2 py-0.5 rounded-full bg-white/90 border border-[#D4A373] text-[10px] font-extrabold text-[#9D2B54]">
                      ค้างเคลียร์ {Math.round(budgetSummary.unsettledTotal).toLocaleString()} {trip.currency}
                    </span>
                  ) : expenses.length > 0 ? (
                    <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] border border-[#86EFAC] text-[10px] font-extrabold text-[#15803D]">
                      ✓ เคลียร์ครบทุกบิลแล้ว
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Brown-bear sparkling 2-mode switch */}
                <div className="bg-[#F3DFC8]/95 p-1 rounded-full border-2 border-[#CFA076] shadow-[inset_0_2px_4px_rgba(122,75,44,0.12)] inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setBudgetView("spent")}
                    className={`px-3 py-1 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                      budgetView === "spent"
                        ? "bg-gradient-to-r from-[#C68B59] to-[#9E6030] text-white border border-[#6E3E1E] shadow-[0_2px_0_#6E3E1E] scale-[1.03]"
                        : "text-[#7A4B2C] hover:bg-[#FFF8F0]/80"
                    }`}
                  >
                    {!isDark && budgetView === "spent" && (
                      <BrownBearIcon className="w-4 h-4 animate-bounce-soft" />
                    )}
                    <span>ยอดใช้จ่าย</span>
                    {!isDark && budgetView === "spent" && (
                      <Sparkles className="w-3 h-3 text-[#FFE699] animate-sparkle" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setBudgetView("unpaid")}
                    className={`px-3 py-1 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                      budgetView === "unpaid"
                        ? "bg-gradient-to-r from-[#B67B52] to-[#8C4D3B] text-white border border-[#6E3E1E] shadow-[0_2px_0_#6E3E1E] scale-[1.03]"
                        : "text-[#7A4B2C] hover:bg-[#FFF8F0]/80"
                    }`}
                  >
                    {budgetView === "unpaid" && (
                      <BrownBearIcon className="w-4 h-4 animate-bounce-soft" />
                    )}
                    <span>ค้างจ่าย</span>
                    {budgetView === "unpaid" && (
                      <Sparkles className="w-3 h-3 text-[#FFE699] animate-sparkle" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Per-member pills: Leaderboard in spent view, unpaid pills in unpaid view */}
            {budgetView === "spent" ? (
              tripScoreboard.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-[#7A4B2C]">
                      🏆 อันดับสายเปย์ประจำทริป
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowScoreRules((v) => !v)}
                      aria-label="กติกาคะแนน"
                      title="ดูกติกาคะแนน"
                      className="w-5 h-5 rounded-full bg-white/90 border border-[#CFA076] text-[#7A4B2C] text-[11px] font-extrabold flex items-center justify-center cursor-pointer hover:bg-[#FFF8F0]"
                    >
                      ?
                    </button>
                  </div>

                  {showScoreRules && (
                    <div className="px-3 py-2 rounded-2xl bg-white/90 border border-[#E6C7A8] text-[11px] font-bold text-[#6E4526]">
                      👑 ออกเงินก่อน +4 • 🥇 จ่ายคนที่ 1 +3 • 🥈 คนที่ 2 +2 • 🥉 คนที่ 3 +1 • อื่นๆ 0 แต้ม
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {tripScoreboard.map(({ member: m, points, amount }, idx) => {
                      const isSelf = m.userId === currentUser.id;
                      const rank = idx + 1;
                      const hasMedal = points > 0 && rank <= 3;
                      const rankBadge =
                        hasMedal && rank === 1
                          ? "🥇"
                          : hasMedal && rank === 2
                            ? "🥈"
                            : hasMedal && rank === 3
                              ? "🥉"
                              : `#${rank}`;
                      const pillClass =
                        hasMedal && rank === 1
                          ? "rank-card-gold text-[#7A4E00]"
                          : hasMedal && rank === 2
                            ? "rank-card-silver text-[#334155]"
                            : hasMedal && rank === 3
                              ? "rank-card-bronze text-[#7A3E12]"
                              : isSelf
                                ? "bg-gradient-to-r from-[#FFF7EC] to-[#FFE7D0] border-2 border-[#B67B52] shadow-[0_2px_0_#C88A56] text-[#5C361B]"
                                : "bg-white/95 border-2 border-[#E6C7A8] hover:border-[#B67B52] shadow-[0_2px_0_#E6C7A8] text-[#4A3B52]";

                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setDetailMemberId(m.userId)}
                          title="กดเพื่อดูรายการของคนนี้"
                          className={`px-2.5 py-1.5 rounded-2xl text-[11px] flex items-center gap-1.5 transition-transform cursor-pointer hover:-translate-y-0.5 ${pillClass}`}
                        >
                          <span className="font-extrabold">{rankBadge}</span>
                          <span className="font-bold">
                            {m.profile.displayName}
                            {isSelf ? " (ฉัน)" : ""}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-full bg-white/80 text-[10px] font-extrabold text-[#92400E]">
                            ⭐ {points} แต้ม
                          </span>
                          <span className="font-extrabold text-[#8C522B]">
                            {amount.toLocaleString()} {trip.currency}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <p className="text-[10px] font-bold text-[#8A5A36] flex items-center gap-1">
                    <BrownBearIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>กดที่ชื่อตัวเองหรือเพื่อนเพื่อดูรายการบิลได้เลย ✨</span>
                  </p>
                </div>
              ) : null
            ) : visibleBudgetMembers.length > 0 ? (
              <div className="space-y-1.5">
                <div className="flex flex-wrap gap-1.5">
                  {visibleBudgetMembers.map(({ member: m, amount }) => {
                    const isSelf = m.userId === currentUser.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setDetailMemberId(m.userId)}
                        title="กดเพื่อดูรายการของคนนี้"
                        className={`px-2.5 py-1.5 rounded-2xl border-2 text-[11px] flex items-center gap-1.5 transition-all cursor-pointer hover:-translate-y-0.5 ${
                          isSelf
                            ? "bg-gradient-to-r from-[#FFF7EC] to-[#FFE7D0] border-[#B67B52] shadow-[0_2px_0_#C88A56] text-[#5C361B]"
                            : "bg-white/95 border-[#E6C7A8] hover:border-[#B67B52] shadow-[0_2px_0_#E6C7A8] text-[#4A3B52]"
                        }`}
                      >
                        {isSelf && <BrownBearIcon className="w-4 h-4 shrink-0" />}
                        <span className="font-bold">
                          {m.profile.displayName}
                          {isSelf ? " (ฉัน)" : ""}:
                        </span>
                        <span className="font-extrabold text-[#D6336C]">
                          {amount.toLocaleString()} {trip.currency}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10px] font-bold text-[#8A5A36] flex items-center gap-1">
                  <BrownBearIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>กดที่ชื่อตัวเองหรือเพื่อนเพื่อดูรายการบิลได้เลย ✨</span>
                </p>
              </div>
            ) : expenses.length > 0 ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DCFCE7] border border-[#86EFAC] text-[11px] font-bold text-[#15803D]">
                <BrownBearIcon className="w-4 h-4" />
                <span>✓ ไม่มีใครค้างจ่ายเลย เคลียร์ครบแล้ว!</span>
              </div>
            ) : null}
          </div>

          <div className="space-y-2.5">
            {expenses.length === 0 && (
              <div className="text-center py-8 rounded-2xl border-2 border-dashed border-[#F0D9E8] text-xs text-[#8C7A96]">
                ยังไม่มีบิลค่าใช้จ่าย กด &ldquo;+ เพิ่มบิลใหม่&rdquo; เพื่อเริ่มหารบิลกันเลย!
              </div>
            )}

            {expenses.map((exp) => {
              const payer = members.find((m) => m.userId === exp.paidBy)?.profile;
              const bank = getThaiBank(exp.bankCode);
              const owedInfo = getExpenseOwedCount(exp);
              const activeSplitUsers = (exp.splitAmong || []).filter(
                (uid) => getExpenseMemberShare(exp, uid) > 0
              );
              const hasPayInfo = Boolean(
                exp.promptPay || exp.bankCode || exp.bankAccountNumber || exp.qrCodeUrl
              );

              return (
                <div
                  key={exp.id}
                  className="p-3 rounded-2xl bg-white border-2 border-[#F0E2EC] space-y-2.5"
                >
                  {/* Header row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-sm font-extrabold text-[#4A3B52]">
                          {exp.title}
                        </p>
                        {exp.splitMode === "custom" && (
                          <span className="px-2 py-0.5 rounded-full bg-[#EDE2FF] text-[#5B328A] text-[10px] font-bold">
                            หารไม่เท่า
                          </span>
                        )}
                        {owedInfo.totalDebtors > 0 &&
                          owedInfo.settledDebtors === owedInfo.totalDebtors && (
                            <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10px] font-bold">
                              ✓ ครบแล้ว
                            </span>
                          )}
                      </div>
                      <p className="text-[11px] text-[#6E5A78] mt-0.5">
                        จ่ายโดย{" "}
                        <span className="font-bold text-[#4A3B52]">
                          {payer?.displayName || "เพื่อน"}
                        </span>{" "}
                        • หาร {activeSplitUsers.length} คน
                        {owedInfo.totalDebtors > 0 &&
                          ` • จ่ายคืนแล้ว ${owedInfo.settledDebtors}/${owedInfo.totalDebtors}`}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-sm font-extrabold text-[#9D2B54] mr-1">
                        {exp.amount.toLocaleString()} {exp.currency}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPayingExpenseId(exp.id)}
                        className="cartoon-btn px-2.5 py-1 rounded-full bg-[#E0F2FE] border border-[#7CC6FE] text-[#075985] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        title="ดูบัญชี / QR โอนเงิน"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        จ่ายเงิน
                      </button>
                      {isMember && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingExpense(exp);
                              setShowExpenseModal(true);
                            }}
                            className="p-1.5 rounded-xl bg-[#FFF3B0] text-[#92400E] hover:brightness-95 cursor-pointer"
                            title="แก้ไขบิล"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingDelete({
                                title: "ลบบิลค่าใช้จ่าย?",
                                description: `คุณต้องการลบบิล "${exp.title}" (${exp.amount.toLocaleString()} ${exp.currency}) ใช่ไหม?`,
                                onConfirm: () => onDeleteExpense(exp.id),
                              })
                            }
                            className="p-1.5 rounded-xl text-[#9D2B54] hover:bg-[#FFE3EC] cursor-pointer"
                            title="ลบบิล"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Bank / PromptPay / QR summary bar */}
                  {hasPayInfo && (
                    <button
                      type="button"
                      onClick={() => setPayingExpenseId(exp.id)}
                      className="w-full px-2.5 py-1.5 rounded-xl bg-[#F4FAFF] border border-[#D4ECFF] flex flex-wrap items-center gap-2 text-left cursor-pointer hover:border-[#7CC6FE]"
                    >
                      {bank && (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#4A3B52]">
                          <ThaiBankCartoonLogo bankCode={bank.code} className="w-5 h-5" />
                          <span>{bank.thaiName}</span>
                          {exp.bankAccountNumber && (
                            <span className="text-[#075985]">
                              ({exp.bankAccountNumber})
                            </span>
                          )}
                        </span>
                      )}
                      {exp.promptPay && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#075985]">
                          <PromptPayCartoonLogo className="w-5 h-5" />
                          PromptPay: {exp.promptPay}
                        </span>
                      )}
                      {exp.qrCodeUrl && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#7CC6FE] text-[10px] font-bold text-[#075985]">
                          <QrCode className="w-3 h-3" />
                          มีรูป QR Code
                        </span>
                      )}
                    </button>
                  )}

                  {/* Per-member split status chips (exclude payer, ranked by payment time) + inline Detail button */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(() => {
                      const debtorUsers = activeSplitUsers.filter(
                        (uid) => uid !== exp.paidBy
                      );
                      const getPaidMs = (uid: string): number => {
                        const ts =
                          exp.paymentProofs?.[uid]?.uploadedAt ||
                          exp.paymentProofs?.[uid]?.reviewedAt ||
                          exp.settledAt?.[uid];
                        if (!ts) return Number.MAX_SAFE_INTEGER;
                        const ms = new Date(ts).getTime();
                        return Number.isNaN(ms) ? Number.MAX_SAFE_INTEGER : ms;
                      };
                      const settledDebtors = debtorUsers
                        .filter((uid) => isExpenseMemberSettled(exp, uid))
                        .sort((a, b) => getPaidMs(a) - getPaidMs(b));
                      const pendingDebtors = debtorUsers.filter(
                        (uid) =>
                          !isExpenseMemberSettled(exp, uid) &&
                          exp.paymentProofs?.[uid]?.status === "pending_review"
                      );
                      const unpaidDebtors = debtorUsers.filter(
                        (uid) =>
                          !isExpenseMemberSettled(exp, uid) &&
                          exp.paymentProofs?.[uid]?.status !== "pending_review"
                      );
                      const orderedDebtors = [
                        ...settledDebtors,
                        ...pendingDebtors,
                        ...unpaidDebtors,
                      ];

                      return orderedDebtors.map((uid) => {
                        const mem = members.find((m) => m.userId === uid);
                        const share = getExpenseMemberShare(exp, uid);
                        const settled = isExpenseMemberSettled(exp, uid);
                        const proof = exp.paymentProofs?.[uid];
                        const isPendingReview =
                          !settled && proof?.status === "pending_review";
                        const canOpenPay =
                          uid === currentUser.id ||
                          currentUser.id === exp.paidBy ||
                          isOwner;
                        const shareLabel = share.toFixed(2).replace(/\.00$/, "");

                        if (settled) {
                          const rank = settledDebtors.indexOf(uid) + 1;
                          const rankBadge =
                            rank === 1
                              ? "🥇"
                              : rank === 2
                                ? "🥈"
                                : rank === 3
                                  ? "🥉"
                                  : `#${rank}`;
                          const chipStyle =
                            rank === 1
                              ? "bg-[#FFF8DC] border-[#F4A900] text-[#7A4E00]"
                              : rank === 2
                                ? "bg-[#F1F5F9] border-[#94A3B8] text-[#334155]"
                                : rank === 3
                                  ? "bg-[#FFF4EB] border-[#E08E52] text-[#7A3E12]"
                                  : "bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]";

                          return (
                            <button
                              key={uid}
                              type="button"
                              onClick={() => {
                                setPayingFocusUserId(uid);
                                setPayingExpenseId(exp.id);
                              }}
                              title="กดเพื่อดูสลิป / จัดการสถานะ"
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold cursor-pointer hover:brightness-95 ${chipStyle}`}
                            >
                              <span>{rankBadge}</span>
                              <span>
                                {mem?.profile.displayName || "เพื่อน"} ({shareLabel})
                              </span>
                              <span className="text-[#15803D] font-extrabold">
                                จ่ายแล้ว
                              </span>
                            </button>
                          );
                        }

                        if (isPendingReview) {
                          return (
                            <button
                              key={uid}
                              type="button"
                              onClick={() => {
                                setPayingFocusUserId(uid);
                                setPayingExpenseId(exp.id);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FEF3C7] border border-[#FCD34D] text-[11px] font-bold text-[#92400E] cursor-pointer hover:brightness-95"
                            >
                              ⏳ {mem?.profile.displayName || "เพื่อน"} ({shareLabel}) รอตรวจสอบ
                            </button>
                          );
                        }

                        return (
                          <span
                            key={uid}
                            className="inline-flex items-center gap-1.5 pl-2.5 pr-1 py-0.5 rounded-full bg-[#FFF0F6] border border-[#FFB5CC] text-[11px] font-bold text-[#9D2B54]"
                          >
                            <span>
                              {mem?.profile.displayName || "เพื่อน"}: {shareLabel}
                            </span>
                            {canOpenPay && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayingFocusUserId(uid);
                                  setPayingExpenseId(exp.id);
                                }}
                                className="px-2 py-0.5 rounded-full bg-[#EDE2FF] border border-[#C4B5FD] text-[#5B328A] text-[10px] font-extrabold cursor-pointer hover:brightness-95"
                              >
                                จ่าย / แนบสลิป
                              </button>
                            )}
                          </span>
                        );
                      });
                    })()}

                    <button
                      type="button"
                      onClick={() => setDetailExpenseId(exp.id)}
                      className="cartoon-btn ml-auto px-3 py-1 rounded-full bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <span>รายละเอียด</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: PACKING CHECKLIST */}
      {tab === "packing" && (
        <div className="space-y-3 overflow-y-auto pr-1 max-h-[540px]">
          <div className="p-3 rounded-2xl bg-[#EEF7FF] border-2 border-[#BCE0FD]">
            <div className="flex justify-between text-xs font-bold text-[#075985] mb-1.5">
              <span>ความคืบหน้าจัดกระเป๋า</span>
              <span>
                {packingDoneCount} / {packingItems.length} ชิ้น
              </span>
            </div>
            <div className="h-3 rounded-full bg-white overflow-hidden border border-[#BCE0FD]">
              <div
                className="h-full bg-[#7CC6FE] transition-all duration-300"
                style={{
                  width: `${
                    packingItems.length
                      ? Math.round((packingDoneCount / packingItems.length) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>

          {isMember && showPackingForm && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!packTitle.trim()) return;
                onAddPacking({
                  tripId: trip.id,
                  title: packTitle.trim(),
                  category: packCat,
                  isChecked: false,
                });
                setPackTitle("");
              }}
              className="flex flex-wrap sm:flex-nowrap gap-2 items-center"
            >
              <input
                ref={packInputRef}
                type="text"
                required
                value={packTitle}
                onChange={(e) => setPackTitle(e.target.value)}
                placeholder="เพิ่มของที่ต้องเตรียม เช่น ครีมกันแดด, พาสปอร์ต..."
                className="flex-1 min-w-[160px] px-3 py-1.5 rounded-xl bg-white border-2 border-[#EDE2FF] text-xs"
              />
              <select
                value={packCat}
                onChange={(e) =>
                  setPackCat(e.target.value as PackingItem["category"])
                }
                className="px-2.5 py-1.5 rounded-xl bg-white border-2 border-[#EDE2FF] text-xs font-bold"
              >
                <option value="shared">ส่วนกลาง</option>
                <option value="documents">เอกสาร</option>
                <option value="clothes">เสื้อผ้า</option>
                <option value="personal">ส่วนตัว</option>
              </select>
              <button
                type="submit"
                data-ui-sound="add"
                className="cartoon-btn px-3.5 py-1.5 rounded-xl bg-[#B185DB] text-white text-xs font-bold border-2 border-[#8A56C2] cursor-pointer"
              >
                + เพิ่ม
              </button>
              <button
                type="button"
                onClick={() => setShowPackingForm(false)}
                className="w-7 h-7 rounded-full bg-[#FFE3EC] text-[#9D2B54] text-xs font-bold flex items-center justify-center cursor-pointer"
                title="ซ่อนช่องเพิ่มของ"
              >
                ×
              </button>
            </form>
          )}

          <div className="space-y-1.5">
            {packingItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between p-2.5 rounded-xl bg-white border-2 border-[#F0E2EC]"
              >
                <button
                  type="button"
                  data-ui-sound={item.isChecked ? "tick-off" : "tick-on"}
                  onClick={() => isMember && onTogglePacking(item.id)}
                  className="flex items-center gap-2.5 text-left flex-1 cursor-pointer"
                >
                  {item.isChecked ? (
                    <CheckSquare className="w-4 h-4 text-[#16A34A] shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-[#B185DB] shrink-0" />
                  )}
                  <span
                    className={`text-xs font-semibold ${
                      item.isChecked ? "line-through text-[#9E8EA8]" : "text-[#4A3B52]"
                    }`}
                  >
                    {item.title}
                  </span>
                </button>
                {isMember && (
                  <button
                    type="button"
                    onClick={() =>
                      setPendingDelete({
                        title: "ลบรายการจัดกระเป๋า?",
                        description: `คุณต้องการลบ "${item.title}" ออกจากรายการจัดกระเป๋าใช่ไหม?`,
                        onConfirm: () => onDeletePacking(item.id),
                      })
                    }
                    className="p-1 text-[#9D2B54] hover:bg-[#FFE3EC] rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: TRIP DETAILS */}
      {tab === "info" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!editStart || !editEnd) return;
            onUpdateTrip({
              title: editTitle.trim() || trip.title,
              description: editDesc.trim(),
              startDate: editStart,
              endDate: editEnd,
              coverGifUrl: editGif.trim() || undefined,
            });
            setSavedNotice(true);
            setTimeout(() => setSavedNotice(false), 2000);
          }}
          className="space-y-3 overflow-y-auto pr-1"
        >
          <div>
            <label className="block text-xs font-bold text-[#5C4B66] mb-1">
              ชื่อทริป
            </label>
            <input
              type="text"
              disabled={!isMember}
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border-2 border-[#F0D9E8] text-xs bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4B66] mb-1">
              วันที่เดินทาง
            </label>
            <DateRangePicker
              disabled={!isMember}
              startDate={editStart}
              endDate={editEnd}
              onChange={(s, e) => {
                setEditStart(s);
                setEditEnd(e);
              }}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4B66] mb-1">
              รายละเอียด / โน้ตทริป
            </label>
            <textarea
              rows={3}
              disabled={!isMember}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border-2 border-[#F0D9E8] text-xs bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4B66] mb-1">
              รูปปกทริป / GIF
            </label>
            <CoverImagePicker
              disabled={!isMember}
              value={editGif}
              onChange={setEditGif}
            />
          </div>
          {isMember && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  className="cartoon-btn px-4 py-2 rounded-xl bg-[#FF8FAB] text-white text-xs font-bold border-2 border-[#E05780] shadow-[0_3px_0_#E05780] cursor-pointer"
                >
                  บันทึกรายละเอียดทริป ✨
                </button>
                {savedNotice && (
                  <span className="text-xs font-bold text-[#15803D]">
                    บันทึกเรียบร้อยแล้ว!
                  </span>
                )}
              </div>

              {isOwner && onOpenDeleteTrip && (
                <button
                  type="button"
                  onClick={onOpenDeleteTrip}
                  className="cartoon-btn px-3 py-2 rounded-xl bg-[#FFE3EC] text-[#9D2B54] text-xs font-bold border-2 border-[#FF8FAB] flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  ลบทริป
                </button>
              )}
            </div>
          )}
        </form>
      )}

      {tab === "photos" && (
        <TripPhotosTab
          trip={trip}
          places={places}
          members={members}
          currentUser={currentUser}
          googleClientId={googleClientId}
          canEdit={isMember}
          isOwner={isOwner}
          photos={photos}
          onPhotosChange={setPhotos}
          onOpenRecap={() => setShowRecapModal(true)}
          controlledShowUpload={showPhotoUpload}
          onControlledShowUploadChange={setShowPhotoUpload}
          hideHeaderUploadButton
        />
      )}

      {showRecapModal && (
        <TripRecapOverlay
          trip={trip}
          places={places}
          members={members}
          photos={photos}
          currentUser={currentUser}
          canEdit={isMember}
          onVote={(photoId) =>
            void patchPhotoFromRecap(photoId, { toggleVote: true })
          }
          onToggleHide={(photoId) =>
            void patchPhotoFromRecap(photoId, { toggleHide: true })
          }
          onToggleTag={(photoId, targetUserId) =>
            void patchPhotoFromRecap(photoId, { toggleTagUserId: targetUserId })
          }
          onAssignPlace={(photoId, placeId) =>
            void patchPhotoFromRecap(photoId, { placeId })
          }
          onUpdateCaption={(photoId, caption) =>
            void patchPhotoFromRecap(photoId, { caption })
          }
          onDelete={(photoId) => void deletePhotoFromRecap(photoId)}
          onClose={() => setShowRecapModal(false)}
        />
      )}

      {showExpenseModal && (
        <ExpenseModal
          tripId={trip.id}
          currency={trip.currency}
          members={members}
          currentUserId={currentUser.id}
          existingExpenses={expenses}
          initialExpense={editingExpense}
          onClose={() => {
            setShowExpenseModal(false);
            setEditingExpense(null);
          }}
          onSave={(data, existingId) => {
            if (existingId) {
              onUpdateExpense(existingId, data);
            } else {
              onAddExpense(data);
            }
          }}
        />
      )}

      {payingExpense && (
        <PayExpenseModal
          trip={trip}
          expense={payingExpense}
          expenses={expenses}
          members={members}
          currentUser={currentUser}
          currentUserId={currentUser.id}
          googleClientId={googleClientId}
          canManageAll={isOwner}
          initialUserId={payingFocusUserId}
          onClose={() => {
            setPayingExpenseId(null);
            setPayingFocusUserId(undefined);
          }}
          onToggleSettled={onToggleExpenseSettled}
          onUpdateExpense={onUpdateExpense}
        />
      )}

      {detailExpense && (
        <ExpenseDetailModal
          expense={detailExpense}
          members={members}
          currentUserId={currentUser.id}
          isOwner={isOwner}
          onClose={() => setDetailExpenseId(null)}
          onOpenPay={(uid) => {
            setPayingFocusUserId(uid);
            setPayingExpenseId(detailExpense.id);
          }}
          onUpdateExpense={onUpdateExpense}
          onToggleSettled={onToggleExpenseSettled}
        />
      )}

      {detailMember && (
        <MemberExpenseDetailModal
          member={detailMember}
          isSelf={detailMember.userId === currentUser.id}
          canPay={detailMember.userId === currentUser.id || isOwner}
          currency={trip.currency}
          initialView={budgetView}
          spentTotal={budgetSummary.spentByMember.get(detailMember.userId) || 0}
          unpaidTotal={budgetSummary.owedByMember.get(detailMember.userId) || 0}
          spentEntries={
            budgetSummary.spentEntriesByMember.get(detailMember.userId) || []
          }
          unpaidEntries={
            budgetSummary.unpaidEntriesByMember.get(detailMember.userId) || []
          }
          onClose={() => setDetailMemberId(null)}
          onOpenPayModal={(expId) => setPayingExpenseId(expId)}
        />
      )}

      {detailPlace && (
        <PlaceDetailModal
          place={detailPlace}
          trip={trip}
          members={members}
          expenses={expenses}
          placePhotos={photos.filter((p) => !p.isHidden && p.placeId === detailPlace.id)}
          currentUser={currentUser}
          googleClientId={googleClientId}
          canEdit={isMember}
          onClose={() => setDetailPlaceId(null)}
          onEdit={onEditPlace}
          onToggleVote={onToggleVote}
          onUpdatePlace={onUpdatePlace}
        />
      )}

      {pendingDelete && (
        <ConfirmDeleteModal
          title={pendingDelete.title}
          description={pendingDelete.description}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            pendingDelete.onConfirm();
            setPendingDelete(null);
          }}
        />
      )}
    </div>
  );
}
