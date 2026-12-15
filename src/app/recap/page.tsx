import React, { Suspense } from "react";
import PublicRecapView from "@/components/photos/PublicRecapView";

export const metadata = {
  title: "Trip Story Recap · PuffyTrip",
  description: "สมุดภาพสรุปทริปท่องเที่ยวแบบอินเทอร์แอคทีฟ พร้อมแผนที่เส้นทาง",
};

export default function PublicRecapPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" aria-busy="true" />}>
      <PublicRecapView />
    </Suspense>
  );
}
