import React, { Suspense } from "react";
import { TravelBearMascot } from "@/components/cartoon/Mascots";
import PublicRecapView from "@/components/photos/PublicRecapView";

export const metadata = {
  title: "Trip Story Recap · PuffyTrip",
  description: "สมุดภาพสรุปทริปท่องเที่ยวแบบอินเทอร์แอคทีฟ พร้อมแผนที่เส้นทาง",
};

export default function PublicRecapPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FFF9FB]">
          <TravelBearMascot className="w-20 h-20" />
        </div>
      }
    >
      <PublicRecapView />
    </Suspense>
  );
}
