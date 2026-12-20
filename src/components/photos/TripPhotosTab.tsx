"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { zipSync } from "fflate";
import {
  Check,
  CheckSquare,
  CloudUpload,
  Copy,
  Download,
  Eye,
  EyeOff,
  Film,
  Heart,
  Layers,
  Link2,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Share2,
  Square,
  Star,
  UserCheck,
} from "lucide-react";
import PhotoLightboxModal from "@/components/photos/PhotoLightboxModal";
import PhotoUploadModal from "@/components/photos/PhotoUploadModal";
import { groupBurstPhotos } from "@/lib/utils/photo-matcher";
import type {
  DriveConnectionStatus,
  Place,
  Trip,
  TripMember,
  TripPhoto,
  TripPhotoShare,
  UserProfile,
} from "@/types/trip";

interface TripPhotosTabProps {
  trip: Trip;
  places: Place[];
  members: TripMember[];
  currentUser: UserProfile;
  googleClientId: string;
  canEdit: boolean;
  isOwner: boolean;
  photos: TripPhoto[];
  onPhotosChange: (next: TripPhoto[]) => void;
  onOpenRecap: () => void;
  controlledShowUpload?: boolean;
  onControlledShowUploadChange?: (open: boolean) => void;
  hideHeaderUploadButton?: boolean;
}

type PhotoFilterMode = "all" | "top" | "mine" | "hidden";

export default function TripPhotosTab({
  trip,
  places,
  members,
  currentUser,
  googleClientId,
  canEdit,
  isOwner,
  photos,
  onPhotosChange,
  onOpenRecap,
  controlledShowUpload,
  onControlledShowUploadChange,
  hideHeaderUploadButton = false,
}: TripPhotosTabProps) {
  const [driveStatus, setDriveStatus] = useState<DriveConnectionStatus>({
    configured: false,
    hasClientSecret: false,
    connected: false,
  });
  const [shareInfo, setShareInfo] = useState<TripPhotoShare | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterMode, setFilterMode] = useState<PhotoFilterMode>("all");
  const [filterPlaceId, setFilterPlaceId] = useState<string>("all");
  const [filterUploaderId, setFilterUploaderId] = useState<string>("all");
  const [showUpload, setShowUpload] = useState(false);
  const isUploadOpen =
    controlledShowUpload !== undefined ? controlledShowUpload : showUpload;
  const setUploadOpen = (open: boolean) => {
    if (onControlledShowUploadChange) {
      onControlledShowUploadChange(open);
    } else {
      setShowUpload(open);
    }
  };
  const [showShareBox, setShowShareBox] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [lightboxPhotoId, setLightboxPhotoId] = useState<string | null>(null);
  const [expandedBurstKeys, setExpandedBurstKeys] = useState<Set<string>>(
    () => new Set()
  );
  const [brokenPhotoIds, setBrokenPhotoIds] = useState<Set<string>>(
    () => new Set()
  );
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [zipping, setZipping] = useState(false);
  const [zipProgress, setZipProgress] = useState("");

  const fetchPhotosAndDrive = useCallback(async () => {
    const [statusRes, photosRes] = await Promise.all([
      fetch(
        `/api/drive/status?userId=${encodeURIComponent(currentUser.id)}`,
        { cache: "no-store" }
      ),
      fetch(
        `/api/photos?tripId=${encodeURIComponent(trip.id)}&userId=${encodeURIComponent(currentUser.id)}`,
        { cache: "no-store" }
      ),
    ]);
    return {
      status: statusRes.ok
        ? ((await statusRes.json()) as DriveConnectionStatus)
        : null,
      photosData: photosRes.ok
        ? ((await photosRes.json()) as {
            photos?: TripPhoto[];
            share?: TripPhotoShare | null;
          })
        : null,
    };
  }, [currentUser.id, trip.id]);

  useEffect(() => {
    let active = true;
    fetchPhotosAndDrive()
      .then(({ status, photosData }) => {
        if (!active) return;
        if (status) setDriveStatus(status);
        if (photosData) {
          if (Array.isArray(photosData.photos)) onPhotosChange(photosData.photos);
          setShareInfo(photosData.share || null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchPhotosAndDrive, onPhotosChange]);

  const placeMap = useMemo(
    () => new Map(places.map((p) => [p.id, p])),
    [places]
  );

  const uploaders = useMemo(() => {
    const map = new Map<string, { id: string; name: string; avatar: string; count: number }>();
    for (const p of photos) {
      if (p.isHidden) continue;
      const cur = map.get(p.uploaderId);
      if (cur) {
        cur.count += 1;
      } else {
        const mem = members.find((m) => m.userId === p.uploaderId)?.profile;
        map.set(p.uploaderId, {
          id: p.uploaderId,
          name: mem?.displayName || p.uploaderName || "เพื่อน",
          avatar: mem?.avatarUrl || p.uploaderAvatarUrl || "",
          count: 1,
        });
      }
    }
    return [...map.values()];
  }, [photos, members]);

  const filteredPhotos = useMemo(() => {
    let list = photos.filter((p) => {
      if (filterMode === "hidden") return p.isHidden;
      if (p.isHidden) return false;
      if (filterMode === "top") return p.voterIds.length > 0;
      if (filterMode === "mine") return p.taggedUserIds.includes(currentUser.id);
      return true;
    });

    if (filterPlaceId !== "all") {
      if (filterPlaceId === "unassigned") {
        list = list.filter((p) => !p.placeId);
      } else {
        list = list.filter((p) => p.placeId === filterPlaceId);
      }
    }

    if (filterUploaderId !== "all") {
      list = list.filter((p) => p.uploaderId === filterUploaderId);
    }

    if (filterMode === "top") {
      return [...list].sort((a, b) => b.voterIds.length - a.voterIds.length);
    }
    return list;
  }, [photos, filterMode, filterPlaceId, filterUploaderId, currentUser.id]);

  const burstClusters = useMemo(
    () => groupBurstPhotos(filteredPhotos),
    [filteredPhotos]
  );

  const activeLightboxPhoto = useMemo(
    () =>
      lightboxPhotoId
        ? filteredPhotos.find((p) => p.id === lightboxPhotoId) ||
          photos.find((p) => p.id === lightboxPhotoId) ||
          null
        : null,
    [lightboxPhotoId, filteredPhotos, photos]
  );

  const patchPhoto = async (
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
        onPhotosChange(
          photos.map((p) => (p.id === photoId ? data.photo! : p))
        );
      }
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    const res = await fetch(
      `/api/photos?photoId=${encodeURIComponent(photoId)}&userId=${encodeURIComponent(currentUser.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      onPhotosChange(photos.filter((p) => p.id !== photoId));
      if (lightboxPhotoId === photoId) setLightboxPhotoId(null);
    }
  };

  const handleDownloadZip = async (targetList: TripPhoto[], label: string) => {
    if (targetList.length === 0 || zipping) return;
    setZipping(true);
    try {
      const filesObj: Record<string, Uint8Array> = {};
      for (let i = 0; i < targetList.length; i++) {
        const p = targetList[i];
        setZipProgress(`กำลังดึงรูป ${i + 1}/${targetList.length}...`);
        const r = await fetch(
          `/api/drive-photo/${encodeURIComponent(p.id)}?download=1&userId=${encodeURIComponent(currentUser.id)}`
        );
        if (!r.ok) continue;
        const buf = new Uint8Array(await r.arrayBuffer());
        const key = filesObj[p.fileName]
          ? `${i + 1}_${p.fileName}`
          : p.fileName || `photo_${i + 1}.jpg`;
        filesObj[key] = buf;
      }
      const entries = Object.keys(filesObj);
      if (entries.length === 0) return;

      setZipProgress("กำลังบีบอัดไฟล์ .zip...");
      const zipped = zipSync(filesObj, { level: 0 });
      const blob = new Blob([new Uint8Array(zipped)], { type: "application/zip" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${trip.title}_${label}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setSelectMode(false);
      setSelectedIds(new Set());
    } finally {
      setZipping(false);
      setZipProgress("");
    }
  };

  const handleUpdateShare = async (patch: {
    isEnabled?: boolean;
    allowDownload?: boolean;
    regenerate?: boolean;
  }) => {
    const res = await fetch("/api/photos/share", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tripId: trip.id,
        userId: currentUser.id,
        ...patch,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { share?: TripPhotoShare };
      if (data.share) setShareInfo(data.share);
    }
  };

  const toggleExpandBurst = (key: string) => {
    setExpandedBurstKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleSelectPhoto = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const publicUrl =
    shareInfo?.shareToken && typeof window !== "undefined"
      ? `${window.location.origin}/recap?token=${shareInfo.shareToken}`
      : "";

  const myTaggedPhotos = photos.filter(
    (p) => !p.isHidden && p.taggedUserIds.includes(currentUser.id)
  );
  const hiddenCount = photos.filter((p) => p.isHidden).length;
  const topPickCount = photos.filter(
    (p) => !p.isHidden && p.voterIds.length > 0
  ).length;

  return (
    <div className="space-y-3 overflow-y-auto pr-1">
      {/* Top Action Header */}
      <div className="p-3 rounded-2xl bg-gradient-to-r from-[#FFF7FB] via-[#FFF9F0] to-[#EEF7FF] border-2 border-[#FFD6E8] flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <p className="text-xs sm:text-sm font-extrabold text-[#4A3B52] flex items-center gap-1.5">
            📷 อัลบั้มทริป ({photos.filter((p) => !p.isHidden).length} รูป)
            <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10px] font-bold">
              0 MB บนเว็บ
            </span>
          </p>
          <p className="text-[11px] text-[#7D6B88]">
            {driveStatus.connected
              ? `Google Drive เชื่อมต่อแล้ว (${driveStatus.googleEmail || currentUser.email})`
              : "เก็บรูปบน Google Drive ส่วนตัว • จัดเข้าสถานที่ด้วย EXIF อัตโนมัติ"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {canEdit && !hideHeaderUploadButton && (
            <button
              type="button"
              data-ui-sound="add"
              onClick={() => setUploadOpen(true)}
              className="cartoon-btn px-3 py-1.5 rounded-full bg-[#FF8FAB] text-white border-2 border-[#E05780] shadow-[0_3px_0_#E05780] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              อัปโหลดรูป
            </button>
          )}

          <button
            type="button"
            onClick={onOpenRecap}
            className="cartoon-btn px-3 py-1.5 rounded-full bg-[#FFF3B0] text-[#7A4E00] border-2 border-[#FFD166] shadow-[0_2px_0_#F59E0B] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
          >
            <Film className="w-3.5 h-3.5" />
            สรุปทริป Story
          </button>

          {isOwner && (
            <button
              type="button"
              data-ui-sound="dropdown"
              onClick={() => setShowShareBox((v) => !v)}
              className="cartoon-btn px-3 py-1.5 rounded-full bg-[#EDE2FF] text-[#5B328A] border-2 border-[#B185DB] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              แชร์สาธารณะ
            </button>
          )}
        </div>
      </div>

      {/* Owner Public Recap Share Panel */}
      {isOwner && showShareBox && (
        <div className="p-3.5 rounded-2xl bg-[#FBF8FF] border-2 border-[#D8B4FE] space-y-2.5 animate-pop-in">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-[#5B328A]">
                🔗 ลิงก์ Public Trip Story (Read-only)
              </p>
              <p className="text-[11px] text-[#7D6B88]">
                คนนอกดูได้เฉพาะแผนที่ + รูปที่ไม่ซ่อน (ไม่เห็นบิลเงิน อีเมล หรือข้อมูลส่วนตัว)
              </p>
            </div>

            <button
              type="button"
              data-ui-sound={shareInfo?.isEnabled ? "tick-off" : "tick-on"}
              onClick={() =>
                void handleUpdateShare({ isEnabled: !shareInfo?.isEnabled })
              }
              className={`cartoon-btn px-3 py-1 rounded-full border-2 text-xs font-extrabold cursor-pointer ${
                shareInfo?.isEnabled
                  ? "bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]"
                  : "bg-white border-[#E5D4FF] text-[#6E5A78]"
              }`}
            >
              {shareInfo?.isEnabled ? "✓ เปิดแชร์อยู่" : "กดเปิดแชร์"}
            </button>
          </div>

          {shareInfo?.isEnabled && shareInfo.shareToken && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  readOnly
                  value={publicUrl}
                  className="flex-1 px-2.5 py-1.5 rounded-xl border border-[#D8B4FE] bg-white text-[11px] font-bold text-[#4A3B52]"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(publicUrl);
                    setCopiedShare(true);
                    setTimeout(() => setCopiedShare(false), 1800);
                  }}
                  className="cartoon-btn px-3 py-1.5 rounded-xl bg-[#B185DB] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedShare ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedShare ? "คัดลอกแล้ว" : "คัดลอก"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleUpdateShare({ regenerate: true })}
                  title="สร้างลิงก์ใหม่ (ยกเลิกลิงก์เก่า)"
                  className="cartoon-btn p-1.5 rounded-xl bg-white border border-[#D8B4FE] text-[#5B328A] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                data-ui-sound={shareInfo.allowDownload ? "tick-off" : "tick-on"}
                onClick={() =>
                  void handleUpdateShare({
                    allowDownload: !shareInfo.allowDownload,
                  })
                }
                className="text-[11px] font-bold text-[#5B328A] inline-flex items-center gap-1.5 cursor-pointer"
              >
                {shareInfo.allowDownload ? (
                  <CheckSquare className="w-3.5 h-3.5 text-[#16A34A]" />
                ) : (
                  <Square className="w-3.5 h-3.5 text-[#B185DB]" />
                )}
                อนุญาตให้ผู้ชมลิงก์สาธารณะกดดาวน์โหลดไฟล์ต้นฉบับได้
              </button>
            </div>
          )}
        </div>
      )}

      {/* Filter Bar */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterMode("all")}
            className={`px-3 py-1 rounded-full text-xs font-bold border cursor-pointer ${
              filterMode === "all"
                ? "bg-[#7CC6FE] text-white border-[#38BDF8]"
                : "bg-white text-[#6E5A78] border-[#E8D5E5]"
            }`}
          >
            ทั้งหมด
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("top")}
            className={`px-3 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1 cursor-pointer ${
              filterMode === "top"
                ? "bg-[#FF8FAB] text-white border-[#E05780]"
                : "bg-white text-[#9D2B54] border-[#FFD6E8]"
            }`}
          >
            <Star className="w-3 h-3" />
            รูปเด็ด ({topPickCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("mine")}
            className={`px-3 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1 cursor-pointer ${
              filterMode === "mine"
                ? "bg-[#B185DB] text-white border-[#8A56C2]"
                : "bg-white text-[#5B328A] border-[#E5D4FF]"
            }`}
          >
            <UserCheck className="w-3 h-3" />
            รูปที่มีฉัน ({myTaggedPhotos.length})
          </button>
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setFilterMode("hidden")}
              className={`px-3 py-1 rounded-full text-xs font-bold border inline-flex items-center gap-1 cursor-pointer ${
                filterMode === "hidden"
                  ? "bg-[#6E5A78] text-white border-[#4A3B52]"
                  : "bg-white text-[#7D6B88] border-[#E2D9E8]"
              }`}
            >
              <EyeOff className="w-3 h-3" />
              ซ่อนอยู่ ({hiddenCount})
            </button>
          )}

          <select
            value={filterPlaceId}
            onChange={(e) => setFilterPlaceId(e.target.value)}
            className="px-2.5 py-1 rounded-full border border-[#BCE0FD] bg-white text-xs font-bold text-[#075985] max-w-[190px]"
          >
            <option value="all">📍 ทุกสถานที่ในทริป</option>
            <option value="unassigned">❓ ยังไม่ระบุสถานที่</option>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.dayNumber ? `Day ${p.dayNumber}: ` : ""}
                {p.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            data-ui-sound={selectMode ? "tick-off" : "tick-on"}
            onClick={() => {
              setSelectMode((v) => !v);
              setSelectedIds(new Set());
            }}
            className={`ml-auto px-3 py-1 rounded-full text-xs font-bold border cursor-pointer ${
              selectMode
                ? "bg-[#B8F2E6] border-[#10B981] text-[#065F46]"
                : "bg-white border-[#E5D4FF] text-[#5B328A]"
            }`}
          >
            {selectMode ? "ยกเลิกเลือก" : "☑️ เลือกโหลด .zip"}
          </button>
        </div>

        {/* Uploader Filter Pills */}
        {uploaders.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-[#7D6B88]">
              กล้องของ:
            </span>
            <button
              type="button"
              onClick={() => setFilterUploaderId("all")}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border cursor-pointer ${
                filterUploaderId === "all"
                  ? "bg-[#4A3B52] text-white border-[#4A3B52]"
                  : "bg-white text-[#6E5A78] border-[#E8D5E5]"
              }`}
            >
              ทุกคน
            </button>
            {uploaders.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => setFilterUploaderId(u.id)}
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 cursor-pointer ${
                  filterUploaderId === u.id
                    ? "bg-[#FFE3EC] text-[#9D2B54] border-[#FF8FAB]"
                    : "bg-white text-[#4A3B52] border-[#F0D9E8]"
                }`}
              >
                {u.avatar && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={u.avatar}
                    alt={u.name}
                    className="w-4 h-4 rounded-full"
                  />
                )}
                <span>
                  {u.name} ({u.count})
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Batch Download Action Bar */}
        {(selectMode || (filterMode === "mine" && myTaggedPhotos.length > 0) || (filterMode === "top" && topPickCount > 0)) && (
          <div className="p-2.5 rounded-2xl bg-[#EEFDF7] border border-[#86EFAC] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#15803D]">
              {zipping
                ? zipProgress
                : selectMode
                  ? `เลือกไว้ ${selectedIds.size} รูป`
                  : filterMode === "mine"
                    ? `มีรูปที่คุณถูกแท็ก ${myTaggedPhotos.length} รูป`
                    : `มีรูปติดดาว ${filteredPhotos.length} รูป`}
            </span>

            <div className="flex flex-wrap gap-1.5">
              {selectMode && (
                <button
                  type="button"
                  disabled={zipping || selectedIds.size === 0}
                  onClick={() =>
                    void handleDownloadZip(
                      filteredPhotos.filter((p) => selectedIds.has(p.id)),
                      "selected"
                    )
                  }
                  className="cartoon-btn px-3 py-1 rounded-full bg-[#10B981] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {zipping ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  โหลดที่เลือก (.zip)
                </button>
              )}

              {!selectMode && filteredPhotos.length > 0 && (
                <button
                  type="button"
                  disabled={zipping}
                  onClick={() =>
                    void handleDownloadZip(
                      filteredPhotos,
                      filterMode === "mine" ? "my-photos" : "top-picks"
                    )
                  }
                  className="cartoon-btn px-3 py-1 rounded-full bg-[#10B981] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {zipping ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  โหลดทั้งหมดนี้ (.zip)
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Gallery Content */}
      {loading ? (
        <div className="py-10 text-center text-xs font-bold text-[#7D6B88] flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#FF5D8F]" />
          กำลังโหลดอัลบั้ม...
        </div>
      ) : burstClusters.length === 0 ? (
        <div className="p-8 rounded-3xl border-2 border-dashed border-[#FFD6E8] bg-white/80 text-center space-y-2.5">
          <p className="text-3xl">📸</p>
          <p className="text-sm font-extrabold text-[#4A3B52]">
            {photos.length === 0
              ? "ยังไม่มีรูปในทริปนี้"
              : "ไม่พบรูปที่ตรงกับตัวกรองนี้"}
          </p>
          <p className="text-xs text-[#7D6B88]">
            อัปโหลดเข้า Google Drive ส่วนตัวของคุณ แล้วระบบจะจับคู่ EXIF เข้าสถานที่ให้อัตโนมัติ!
          </p>
          {canEdit && photos.length === 0 && (
            <button
              type="button"
              data-ui-sound="add"
              onClick={() => setUploadOpen(true)}
              className="cartoon-btn px-4 py-2 rounded-full bg-[#FF8FAB] text-white border-2 border-[#E05780] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CloudUpload className="w-4 h-4" />
              อัปโหลดรูปแรกของทริป
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {burstClusters.map((cluster) => {
            const isBurst = cluster.photos.length > 1;
            const expanded = expandedBurstKeys.has(cluster.key);
            const itemsToRender =
              isBurst && expanded ? cluster.photos : [cluster.leadPhoto];

            return itemsToRender.map((photo, idx) => {
              const voted = photo.voterIds.includes(currentUser.id);
              const isSelected = selectedIds.has(photo.id);
              const isBroken = brokenPhotoIds.has(photo.id);
              const place = photo.placeId ? placeMap.get(photo.placeId) : null;
              const thumbUrl = `/api/drive-photo/${encodeURIComponent(
                photo.id
              )}?size=w600&userId=${encodeURIComponent(currentUser.id)}`;

              return (
                <div
                  key={photo.id}
                  className={`relative rounded-2xl overflow-hidden border-2 bg-white shadow-sm group ${
                    isSelected
                      ? "border-[#10B981] ring-2 ring-[#10B981]/30"
                      : "border-[#F0D9E8]"
                  }`}
                >
                  <div
                    onClick={() => {
                      if (selectMode) toggleSelectPhoto(photo.id);
                      else setLightboxPhotoId(photo.id);
                    }}
                    className="aspect-square bg-[#FFF3B0]/40 relative cursor-pointer overflow-hidden"
                  >
                    {isBroken ? (
                      <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center bg-[#FFF5F7] text-[#9D2B54] gap-1">
                        <Link2 className="w-5 h-5 opacity-70" />
                        <span className="text-[10px] font-bold">
                          ไฟล์ไม่อยู่ใน Drive
                        </span>
                        {(photo.uploaderId === currentUser.id || isOwner) && (
                          <button
                            type="button"
                            data-ui-sound="cancel"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDeletePhoto(photo.id);
                            }}
                            className="px-2 py-0.5 rounded-full bg-[#FFE3EC] text-[10px] font-bold"
                          >
                            ลบรายการ
                          </button>
                        )}
                      </div>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumbUrl}
                        alt={photo.fileName}
                        loading="lazy"
                        onError={() =>
                          setBrokenPhotoIds((prev) => new Set(prev).add(photo.id))
                        }
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    )}

                    {/* Top-left Burst Stack or Place Pill */}
                    <div className="absolute top-1.5 left-1.5 right-1.5 flex items-start justify-between gap-1 pointer-events-none">
                      {isBurst && idx === 0 ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpandBurst(cluster.key);
                          }}
                          className="pointer-events-auto px-2 py-0.5 rounded-full bg-[#4A3B52]/85 text-white text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Layers className="w-3 h-3" />
                          {expanded
                            ? "ย่อชุด"
                            : `x${cluster.photos.length} รูปคล้าย`}
                        </button>
                      ) : (
                        <span />
                      )}

                      {selectMode && (
                        <span
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center text-[10px] font-extrabold ${
                            isSelected
                              ? "bg-[#10B981] border-white text-white"
                              : "bg-white/85 border-[#4A3B52] text-transparent"
                          }`}
                        >
                          ✓
                        </span>
                      )}
                    </div>

                    {/* Bottom overlay */}
                    <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/65 via-black/25 to-transparent flex items-end justify-between gap-1">
                      <span className="text-[10px] font-bold text-white truncate flex items-center gap-0.5">
                        <MapPin className="w-2.5 h-2.5 shrink-0" />
                        {place ? place.name : "ยังไม่ระบุ"}
                      </span>

                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          data-ui-sound={voted ? "heart-off" : "heart-on"}
                          onClick={() =>
                            void patchPhoto(photo.id, { action: "vote" })
                          }
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold inline-flex items-center gap-0.5 cursor-pointer ${
                            voted
                              ? "bg-[#FF8FAB] text-white"
                              : "bg-white/90 text-[#4A3B52]"
                          }`}
                        >
                          <Heart
                            className={`w-2.5 h-2.5 ${voted ? "fill-white" : ""}`}
                          />
                          {photo.voterIds.length}
                        </button>

                        {canEdit && (
                          <button
                            type="button"
                            data-ui-sound={photo.isHidden ? "tick-on" : "tick-off"}
                            onClick={() =>
                              void patchPhoto(photo.id, { action: "hide" })
                            }
                            title={photo.isHidden ? "เลิกซ่อน" : "ซ่อนรูป"}
                            className="p-1 rounded-full bg-white/90 text-[#6E5A78] hover:text-[#9D2B54] cursor-pointer"
                          >
                            {photo.isHidden ? (
                              <Eye className="w-2.5 h-2.5" />
                            ) : (
                              <EyeOff className="w-2.5 h-2.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            });
          })}
        </div>
      )}

      {isUploadOpen && (
        <PhotoUploadModal
          trip={trip}
          places={places}
          currentUser={currentUser}
          googleClientId={googleClientId}
          driveStatus={driveStatus}
          onDriveConnected={setDriveStatus}
          onUploaded={(created) => {
            onPhotosChange([...photos, ...created]);
          }}
          onClose={() => setUploadOpen(false)}
        />
      )}

      {activeLightboxPhoto && (
        <PhotoLightboxModal
          key={activeLightboxPhoto.id}
          photo={activeLightboxPhoto}
          hasPrev={
            filteredPhotos.findIndex((p) => p.id === activeLightboxPhoto.id) > 0
          }
          hasNext={
            filteredPhotos.findIndex((p) => p.id === activeLightboxPhoto.id) <
            filteredPhotos.length - 1
          }
          onPrev={() => {
            const idx = filteredPhotos.findIndex(
              (p) => p.id === activeLightboxPhoto.id
            );
            if (idx > 0) setLightboxPhotoId(filteredPhotos[idx - 1].id);
          }}
          onNext={() => {
            const idx = filteredPhotos.findIndex(
              (p) => p.id === activeLightboxPhoto.id
            );
            if (idx >= 0 && idx < filteredPhotos.length - 1) {
              setLightboxPhotoId(filteredPhotos[idx + 1].id);
            }
          }}
          places={places}
          members={members}
          currentUser={currentUser}
          canEdit={canEdit}
          canDelete={
            activeLightboxPhoto.uploaderId === currentUser.id || isOwner
          }
          onVote={(id) => void patchPhoto(id, { action: "vote" })}
          onToggleHide={(id) => void patchPhoto(id, { action: "hide" })}
          onToggleTag={(id, targetUserId) =>
            void patchPhoto(id, { action: "tag", targetUserId })
          }
          onAssignPlace={(id, placeId) =>
            void patchPhoto(id, { action: "assign_place", placeId })
          }
          onUpdateCaption={(id, caption) =>
            void patchPhoto(id, { action: "caption", caption })
          }
          onDelete={(id) => void handleDeletePhoto(id)}
          onClose={() => setLightboxPhotoId(null)}
        />
      )}
    </div>
  );
}
