"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Calendar, History, Plus, Sparkles } from "lucide-react";
import { SparkleDecor, TravelBearMascot } from "@/components/cartoon/Mascots";
import PastelTripMap from "@/components/map/PastelTripMap";
import AddPlaceModal from "@/components/trip/AddPlaceModal";
import CreateTripModal from "@/components/trip/CreateTripModal";
import InviteModal from "@/components/trip/InviteModal";
import MembersBar from "@/components/trip/MembersBar";
import TopNavbar from "@/components/trip/TopNavbar";
import TripRightPanel from "@/components/trip/TripRightPanel";
import { useTripAppStore } from "@/lib/store/trip-store";
import { isTripActiveOrRecent } from "@/lib/utils/trip-dates";
import type { Place } from "@/types/trip";

function countTripDays(start: string, end: string): number {
  const s = new Date(start);
  const e = new Date(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 3;
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(1, Math.min(diff, 30));
}

function HomePageContent() {
  const store = useTripAppStore();
  const searchParams = useSearchParams();
  const queryTripId = searchParams.get("tripId") || "";

  const [selectedTripId, setSelectedTripId] = useState<string>("");
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);

  const [showCreateTrip, setShowCreateTrip] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showAddPlace, setShowAddPlace] = useState(false);
  const [editingPlace, setEditingPlace] = useState<Place | null>(null);

  const activeTrips = useMemo(
    () => store.db.trips.filter((t) => isTripActiveOrRecent(t, store.todayUtcMs)),
    [store.db.trips, store.todayUtcMs]
  );

  const activeTrip = useMemo(() => {
    const manualId = selectedTripId || queryTripId;
    if (manualId) {
      const found = store.db.trips.find((t) => t.id === manualId);
      if (found) return found;
    }
    return activeTrips[0] || null;
  }, [store.db.trips, activeTrips, selectedTripId, queryTripId]);

  const tripMembers = useMemo(
    () =>
      activeTrip
        ? store.db.members.filter((m) => m.tripId === activeTrip.id)
        : [],
    [store.db.members, activeTrip]
  );

  const tripRequests = useMemo(
    () =>
      activeTrip
        ? store.db.requests.filter((r) => r.tripId === activeTrip.id)
        : [],
    [store.db.requests, activeTrip]
  );

  const tripInvites = useMemo(
    () =>
      activeTrip
        ? store.db.invites.filter((i) => i.tripId === activeTrip.id)
        : [],
    [store.db.invites, activeTrip]
  );

  const tripPlaces = useMemo(
    () =>
      activeTrip
        ? store.db.places.filter((p) => p.tripId === activeTrip.id)
        : [],
    [store.db.places, activeTrip]
  );

  const tripExpenses = useMemo(
    () =>
      activeTrip
        ? store.db.expenses.filter((e) => e.tripId === activeTrip.id)
        : [],
    [store.db.expenses, activeTrip]
  );

  const tripPacking = useMemo(
    () =>
      activeTrip
        ? store.db.packingItems.filter((i) => i.tripId === activeTrip.id)
        : [],
    [store.db.packingItems, activeTrip]
  );

  if (!store.ready) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3">
        <TravelBearMascot className="w-24 h-24" />
        <p className="text-sm font-bold text-[#6E5A78]">
          กำลังเตรียมกระเป๋าและแผนที่พาสเทล...
        </p>
      </div>
    );
  }

  if (!activeTrip) {
    return (
      <div className="min-h-screen flex flex-col">
        <TopNavbar
          authMode={store.authMode}
          currentUser={store.currentUser}
          trips={store.db.trips}
          todayUtcMs={store.todayUtcMs}
          activeTripId=""
          onSelectTrip={(id) => setSelectedTripId(id)}
          onOpenCreateTrip={() => setShowCreateTrip(true)}
          onSignOut={store.signOut}
          onSwitchDemoUser={store.switchDemoUser}
          onResetDemo={store.resetDemoData}
        />
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="cartoon-card max-w-md w-full p-6 text-center space-y-3">
            <TravelBearMascot className="w-20 h-20 mx-auto" />
            <h1 className="text-xl font-extrabold text-[#4A3B52]">
              ยังไม่มีทริปที่กำลังจะเดินทาง
            </h1>
            <p className="text-xs text-[#6E5A78]">
              ทริปที่จบไปแล้วเกิน 7 วันจะถูกเก็บไว้ในหน้า Profile → Trip History ครับ
            </p>
            <div className="flex justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateTrip(true)}
                className="cartoon-btn px-4 py-2 rounded-full bg-[#FFD166] text-[#6B4400] text-xs font-bold border-2 border-[#F59E0B] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                สร้างแพลนใหม่
              </button>
              <Link
                href="/profile"
                className="cartoon-btn px-4 py-2 rounded-full bg-[#EDE2FF] text-[#5B328A] text-xs font-bold border-2 border-[#B185DB] flex items-center gap-1"
              >
                <History className="w-4 h-4" />
                ดูประวัติทริป
              </Link>
            </div>
          </div>
        </div>
        {showCreateTrip && (
          <CreateTripModal
            onClose={() => setShowCreateTrip(false)}
            onCreate={(input) => {
              const created = store.createTrip(input);
              setSelectedTripId(created.id);
            }}
          />
        )}
      </div>
    );
  }

  const isOwner = activeTrip.ownerId === store.currentUser.id;
  const isMember = tripMembers.some((m) => m.userId === store.currentUser.id);
  const dayCount = countTripDays(activeTrip.startDate, activeTrip.endDate);
  const isArchivedTrip = !isTripActiveOrRecent(activeTrip, store.todayUtcMs);

  return (
    <div className="min-h-screen flex flex-col pb-8">
      <TopNavbar
        authMode={store.authMode}
        currentUser={store.currentUser}
        trips={store.db.trips}
        todayUtcMs={store.todayUtcMs}
        activeTripId={activeTrip.id}
        onSelectTrip={(id) => {
          setSelectedTripId(id);
          setSelectedPlaceId(null);
        }}
        onOpenCreateTrip={() => setShowCreateTrip(true)}
        onSignOut={store.signOut}
        onSwitchDemoUser={store.switchDemoUser}
        onResetDemo={store.resetDemoData}
      />

      <main className="max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-4 space-y-4">
        {isArchivedTrip && (
          <div className="cartoon-card px-4 py-2.5 bg-[#EDE2FF]/90 border-[#B185DB] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#5B328A] flex items-center gap-1.5">
              <History className="w-4 h-4" />
              กำลังเปิดดูประวัติทริปย้อนหลัง (จบทริปไปแล้วเกิน 7 วัน จึงไม่ได้แสดงในตัวเลือกหน้าหลัก)
            </span>
            <Link
              href="/profile"
              className="px-3 py-1 rounded-full bg-white text-[#5B328A] text-xs font-bold border border-[#B185DB]"
            >
              กลับไปหน้า Profile → Trip History
            </Link>
          </div>
        )}

        {/* Cute Trip Hero Header Card */}
        <section className="cartoon-card p-4 sm:p-5 bg-gradient-to-r from-[#FFE3EC]/85 via-[#FFF9F0] to-[#D6EEFF]/85 relative overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              {activeTrip.coverGifUrl ? (
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-white shadow-md overflow-hidden shrink-0 bg-[#FFF3B0]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeTrip.coverGifUrl}
                    alt="Trip Sticker GIF"
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <TravelBearMascot className="w-16 h-16 shrink-0" />
              )}

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-extrabold text-[#4A3B52]">
                    {activeTrip.title}
                  </h1>
                  <SparkleDecor className="w-5 h-5" />
                </div>
                <p className="text-xs sm:text-sm text-[#5C4B66] mt-0.5 max-w-2xl">
                  {activeTrip.description || "มาช่วยกันปักหมุดสถานที่น่ารักๆ ลงทริปนี้กันเถอะ!"}
                </p>
                <div className="flex flex-wrap items-center gap-2 mt-2 text-xs font-bold">
                  <span className="inline-flex items-center gap-1 bg-white/90 px-2.5 py-1 rounded-full border border-[#FFD6E8] text-[#9D2B54]">
                    <Calendar className="w-3.5 h-3.5" />
                    {activeTrip.startDate} → {activeTrip.endDate} ({dayCount} วัน)
                  </span>
                  <span className="inline-flex items-center gap-1 bg-white/90 px-2.5 py-1 rounded-full border border-[#BCE0FD] text-[#075985]">
                    <Sparkles className="w-3.5 h-3.5 text-[#7CC6FE]" />
                    ปักหมุดแล้ว {tripPlaces.length} สถานที่
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* RESPONSIVE WORKSPACE (Matches Item #9):
            Desktop (lg+): Top = Members, Bottom-Left = Map, Bottom-Right = Trip Plan
            Mobile (<lg): Top = Map, Middle = Members, Bottom = Trip Plan */}
        <div className="flex flex-col lg:grid lg:grid-cols-12 gap-4 items-stretch">
          {/* Members & Join Requests */}
          <div className="order-2 lg:order-1 lg:col-span-12">
            <MembersBar
              members={tripMembers}
              requests={tripRequests}
              currentUser={store.currentUser}
              isOwner={isOwner}
              isMember={isMember}
              onOpenInvite={() => setShowInviteModal(true)}
              onRespondRequest={store.respondJoinRequest}
              onSendJoinRequest={() => store.sendJoinRequest(activeTrip.id)}
            />
          </div>

          {/* Left (Desktop) / Top (Mobile): 2-Layer Pastel Interactive Map */}
          <div className="order-1 lg:order-2 lg:col-span-6">
            <PastelTripMap
              places={tripPlaces}
              tripCountries={activeTrip.countries}
              selectedPlaceId={selectedPlaceId}
              onSelectPlace={setSelectedPlaceId}
            />
          </div>

          {/* Right (Desktop) / Bottom (Mobile): Time-sorted Trip Plan + Tabs */}
          <div className="order-3 lg:order-3 lg:col-span-6">
            <TripRightPanel
              key={activeTrip.id}
              trip={activeTrip}
              dayCount={dayCount}
              places={tripPlaces}
              members={tripMembers}
              expenses={tripExpenses}
              packingItems={tripPacking}
              currentUser={store.currentUser}
              isMember={isMember}
              selectedPlaceId={selectedPlaceId}
              onSelectPlace={setSelectedPlaceId}
              onOpenAddPlace={() => {
                setEditingPlace(null);
                setShowAddPlace(true);
              }}
              onEditPlace={(place) => {
                setEditingPlace(place);
                setShowAddPlace(true);
              }}
              onDeletePlace={store.deletePlace}
              onToggleVote={store.togglePlaceVote}
              onMovePlaceToDay={(placeId, day) =>
                store.updatePlace(placeId, { dayNumber: day })
              }
              onAddExpense={store.addExpense}
              onDeleteExpense={store.deleteExpense}
              onAddPacking={store.addPackingItem}
              onTogglePacking={store.togglePackingItem}
              onDeletePacking={store.deletePackingItem}
              onUpdateTrip={(patch) => store.updateTrip(activeTrip.id, patch)}
            />
          </div>
        </div>
      </main>

      {/* Modals */}
      {showCreateTrip && (
        <CreateTripModal
          onClose={() => setShowCreateTrip(false)}
          onCreate={(input) => {
            const created = store.createTrip(input);
            setSelectedTripId(created.id);
          }}
        />
      )}

      {showInviteModal && (
        <InviteModal
          trip={activeTrip}
          invites={tripInvites}
          onClose={() => setShowInviteModal(false)}
          onSendEmailInvite={(email) =>
            store.sendDirectInvite(activeTrip.id, email)
          }
        />
      )}

      {showAddPlace && (
        <AddPlaceModal
          trip={activeTrip}
          dayCount={dayCount}
          initialPlace={editingPlace}
          onClose={() => {
            setShowAddPlace(false);
            setEditingPlace(null);
          }}
          onSave={(data) => {
            if (editingPlace) {
              store.updatePlace(editingPlace.id, data);
            } else {
              const created = store.addPlace(data);
              setSelectedPlaceId(created.id);
            }
          }}
        />
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex flex-col items-center justify-center gap-3">
          <TravelBearMascot className="w-24 h-24" />
          <p className="text-sm font-bold text-[#6E5A78]">
            กำลังเตรียมกระเป๋าและแผนที่พาสเทล...
          </p>
        </div>
      }
    >
      <HomePageContent />
    </Suspense>
  );
}
