"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Calendar, CheckCircle2, MapPin, Send, Users } from "lucide-react";
import { CloudMascot, TravelBearMascot } from "@/components/cartoon/Mascots";
import { isUserTripMember, useTripAppStore } from "@/lib/store/trip-store";

function JoinTripContent() {
  const router = useRouter();
  const params = useParams<{ code: string }>();
  const store = useTripAppStore();
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const paramCode = (params?.code || "").toUpperCase();
  const code = useMemo(() => {
    if (store.ready && typeof window !== "undefined") {
      const m = window.location.pathname.match(/\/join\/([^/?#]+)/i);
      if (m?.[1]) {
        return decodeURIComponent(m[1]).toUpperCase();
      }
    }
    return paramCode;
  }, [store.ready, paramCode]);

  useEffect(() => {
    if (store.ready && !store.currentUser) {
      router.replace(`/login?next=/join/${code}`);
    }
  }, [store.ready, store.currentUser, router, code]);

  const trip = useMemo(
    () => store.db.trips.find((t) => t.inviteCode.toUpperCase() === code),
    [store.db.trips, code]
  );

  const members = useMemo(
    () => (trip ? store.db.members.filter((m) => m.tripId === trip.id) : []),
    [store.db.members, trip]
  );

  const placesCount = useMemo(
    () => (trip ? store.db.places.filter((p) => p.tripId === trip.id).length : 0),
    [store.db.places, trip]
  );

  if (!store.ready || !store.currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <TravelBearMascot className="w-20 h-20" />
      </div>
    );
  }

  if (store.isSuspended) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="cartoon-card max-w-md w-full p-6 text-center space-y-4 bg-white/95">
          <TravelBearMascot className="w-20 h-20 mx-auto" />
          <h1 className="text-xl font-extrabold text-[#9D2B54]">
            บัญชีถูกระงับการใช้งานชั่วคราว
          </h1>
          <button
            type="button"
            onClick={async () => {
              await store.signOut();
              router.replace("/login");
            }}
            className="cartoon-btn px-5 py-2.5 rounded-full bg-[#FFE3EC] text-[#9D2B54] border-2 border-[#FF8FAB] text-xs font-bold cursor-pointer"
          >
            ออกจากระบบ
          </button>
        </div>
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="cartoon-card max-w-md w-full p-6 text-center space-y-3">
          <CloudMascot className="w-20 h-14 mx-auto" />
          <h1 className="text-xl font-extrabold text-[#4A3B52]">
            ไม่พบทริปจากรหัส &ldquo;{code}&rdquo;
          </h1>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FF8FAB] text-white text-xs font-bold"
          >
            <ArrowLeft className="w-4 h-4" />
            กลับหน้าหลัก
          </Link>
        </div>
      </div>
    );
  }

  const isMember = isUserTripMember(trip, members, store.currentUser);
  const myRequest = store.db.requests.find(
    (r) =>
      r.tripId === trip.id &&
      (r.userId === store.currentUser!.id ||
        r.profile?.email?.toLowerCase() === store.currentUser!.email.toLowerCase())
  );

  const handleRequest = (e: React.FormEvent) => {
    e.preventDefault();
    store.sendJoinRequest(trip.id, message);
    setSubmitted(true);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="cartoon-card max-w-lg w-full p-6 bg-white/95 space-y-4 animate-pop-in">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#6E5A78] hover:text-[#FF5D8F]"
          >
            <ArrowLeft className="w-4 h-4" />
            กลับหน้าทริป
          </Link>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-full bg-[#EDE2FF] text-[#5B328A]">
            CODE: {trip.inviteCode}
          </span>
        </div>

        <div className="text-center space-y-2">
          <TravelBearMascot className="w-20 h-20 mx-auto" />
          <p className="text-xs font-bold text-[#FF5D8F]">💌 คำเชิญเข้าร่วมทริป</p>
          <h1 className="text-2xl font-extrabold text-[#4A3B52]">{trip.title}</h1>
          {trip.description ? (
            <p className="text-xs text-[#5C4B66]">{trip.description}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap justify-center gap-2 text-xs font-bold">
          <span className="px-3 py-1 rounded-full bg-[#FFE3EC] text-[#9D2B54] flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            {trip.startDate} → {trip.endDate}
          </span>
          <span className="px-3 py-1 rounded-full bg-[#D6EEFF] text-[#075985] flex items-center gap-1">
            <Users className="w-3.5 h-3.5" />
            สมาชิก {members.length} คน
          </span>
          <span className="px-3 py-1 rounded-full bg-[#FFF3B0] text-[#92400E] flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5" />
            {placesCount} สถานที่
          </span>
        </div>

        {isMember ? (
          <div className="p-4 rounded-2xl bg-[#DCFCE7] border-2 border-[#6EE7B7] text-center space-y-2">
            <p className="text-sm font-bold text-[#166534] flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-5 h-5" />
              คุณเป็นสมาชิกในทริปนี้แล้ว
            </p>
            <Link
              href={`/?tripId=${trip.id}`}
              className="inline-block px-4 py-2 rounded-full bg-[#4ADE80] text-white text-xs font-bold"
            >
              เข้าไปวางแผนทริปเลย ✈️
            </Link>
          </div>
        ) : myRequest?.status === "pending" || submitted ? (
          <div className="p-4 rounded-2xl bg-[#FFF3B0] border-2 border-[#FFD166] text-center">
            <p className="text-sm font-bold text-[#7A4E00]">
              ⏳ รอเจ้าของทริปอนุมัติ
            </p>
          </div>
        ) : (
          <form onSubmit={handleRequest} className="space-y-3">
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="ข้อความถึงเจ้าของทริป (ไม่บังคับ)"
              className="w-full px-3.5 py-2 rounded-xl border-2 border-[#F0D9E8] text-xs"
            />
            <button
              type="submit"
              className="cartoon-btn w-full py-2.5 rounded-xl bg-[#FF8FAB] text-white font-bold text-sm border-2 border-[#E05780] shadow-[0_3px_0_#E05780] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              ส่ง Request ขอเข้าร่วมทริป
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function JoinTripClient() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <TravelBearMascot className="w-20 h-20" />
        </div>
      }
    >
      <JoinTripContent />
    </Suspense>
  );
}
