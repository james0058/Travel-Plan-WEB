"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, ArrowRight, Sparkles } from "lucide-react";
import { PlaneMascot, TravelBearMascot } from "@/components/cartoon/Mascots";
import TripRecapOverlay from "@/components/photos/TripRecapOverlay";
import type { Place, PublicRecapPayload, TripPhoto } from "@/types/trip";

export default function PublicRecapView() {
  const searchParams = useSearchParams();
  const queryToken = searchParams.get("token");

  const resolvedToken = useMemo(() => {
    if (queryToken) return queryToken;
    if (typeof window !== "undefined") {
      const m = window.location.pathname.match(/\/recap\/([^/]+)/);
      if (m?.[1]) return decodeURIComponent(m[1]);
    }
    return "";
  }, [queryToken]);

  const [fetchedForToken, setFetchedForToken] = useState<string | null>(null);
  const [payload, setPayload] = useState<PublicRecapPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!resolvedToken) return;
    let active = true;

    fetch(`/api/public/recap?token=${encodeURIComponent(resolvedToken)}`)
      .then(async (res) => {
        const data = (await res.json()) as PublicRecapPayload & { error?: string };
        if (!res.ok) {
          throw new Error(
            data.error || "ไม่พบ Story Recap หรือเจ้าของทริปปิดการแชร์ไว้"
          );
        }
        return data;
      })
      .then((data) => {
        if (!active) return;
        setPayload(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setPayload(null);
        setError(err instanceof Error ? err.message : "โหลด Story Recap ไม่สำเร็จ");
      })
      .finally(() => {
        if (active) setFetchedForToken(resolvedToken);
      });

    return () => {
      active = false;
    };
  }, [resolvedToken]);

  const loading = Boolean(resolvedToken) && fetchedForToken !== resolvedToken;
  const displayError = !resolvedToken
    ? "ไม่พบรหัสลิงก์ Story Recap ใน URL"
    : error;

  const placesForRecap = useMemo<Place[]>(() => {
    if (!payload) return [];
    return payload.places.map((p) => ({
      id: p.id,
      tripId: payload.trip.id,
      name: p.name,
      category: p.category,
      lat: p.lat,
      lng: p.lng,
      countryCode: p.countryCode,
      countryName: p.countryName,
      provinceId: p.provinceId,
      provinceName: p.provinceName,
      districtId: p.districtId,
      districtName: p.districtName,
      dayNumber: p.dayNumber,
      startTime: p.startTime,
      endTime: p.endTime,
      iconUrl: p.iconUrl,
      customEmoji: p.customEmoji,
      addedBy: {
        id: "",
        email: "",
        displayName: "",
        avatarUrl: "",
      },
      mapsUrl: "",
      voterIds: [],
      createdAt: "",
    }));
  }, [payload]);

  const photosForRecap = useMemo<TripPhoto[]>(() => {
    if (!payload) return [];
    return payload.photos.map((ph) => ({
      id: ph.id,
      tripId: payload.trip.id,
      placeId: ph.placeId,
      uploaderId: "",
      uploaderName: "",
      driveFileId: "",
      driveFolderId: "",
      fileName: ph.fileName,
      mimeType: "image/jpeg",
      sizeBytes: 0,
      width: ph.width,
      height: ph.height,
      takenAt: ph.takenAt,
      matchSource: ph.placeId ? "manual" : "unassigned",
      caption: ph.caption,
      voterIds: [],
      taggedUserIds: [],
      isHidden: false,
      createdAt: ph.takenAt || "",
    }));
  }, [payload]);

  const voterCountByPhotoId = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const ph of payload?.photos || []) {
      counts[ph.id] = ph.voterCount || 0;
    }
    return counts;
  }, [payload]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#FFF4F8] via-[#FFFDF2] to-[#ECF7FF] px-3 sm:px-6 py-4 flex flex-col">
      <header className="w-full max-w-6xl mx-auto mb-4 flex items-center justify-between gap-3 bg-white/90 px-4 py-2.5 rounded-3xl border-2 border-[#FFE3EC] shadow-sm">
        <div className="flex items-center gap-2.5">
          <PlaneMascot className="w-8 h-8" />
          <div>
            <p className="text-sm sm:text-base font-extrabold text-[#4A3B52] flex items-center gap-1">
              PuffyTrip
              <Sparkles className="w-3.5 h-3.5 text-[#FF8FAB]" />
            </p>
            <p className="text-[11px] font-semibold text-[#8E7C99]">
              Public Travel Story Recap
            </p>
          </div>
        </div>

        <Link
          href="/login"
          className="cartoon-btn px-3.5 py-1.5 rounded-full bg-[#FF8FAB] text-white text-xs font-extrabold border-2 border-[#E05780] shadow-[0_2px_0_#E05780] inline-flex items-center gap-1"
        >
          วางแผนทริปของคุณ
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </header>

      <main className="flex-1 flex flex-col justify-center">
        {loading ? (
          <div className="cartoon-card max-w-md mx-auto p-8 bg-white/95 border-[#FFD6E8] text-center space-y-3">
            <TravelBearMascot className="w-16 h-16 mx-auto animate-bounce" />
            <p className="text-sm font-extrabold text-[#4A3B52]">
              กำลังเปิดสมุดภาพความทรงจำทริป...
            </p>
          </div>
        ) : displayError || !payload ? (
          <div className="cartoon-card max-w-md mx-auto p-7 bg-white/95 border-[#FFB5CC] text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-[#D6336C] mx-auto" />
            <h1 className="text-base font-extrabold text-[#4A3B52]">
              ไม่สามารถเปิด Story Recap นี้ได้
            </h1>
            <p className="text-xs text-[#7D6B88]">
              {displayError || "ลิงก์อาจหมดอายุหรือเจ้าของทริปปิดการแชร์สาธารณะแล้ว"}
            </p>
            <Link
              href="/login"
              className="cartoon-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#A8DCFF] text-[#075985] text-xs font-extrabold border-2 border-[#7CC6FE] shadow-[0_2px_0_#7CC6FE]"
            >
              กลับหน้าเข้าสู่ระบบ
            </Link>
          </div>
        ) : (
          <TripRecapOverlay
            trip={payload.trip}
            places={placesForRecap}
            photos={photosForRecap}
            voterCountByPhotoId={voterCountByPhotoId}
            shareToken={resolvedToken}
            allowDownload={payload.allowDownload}
            embedded={true}
            canEdit={false}
          />
        )}
      </main>

      <footer className="mt-6 text-center text-xs font-bold text-[#8E7C99] flex items-center justify-center gap-1.5">
        <span>By James</span>
        <span aria-hidden="true">🧸</span>
      </footer>
    </div>
  );
}
