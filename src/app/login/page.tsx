import React, { Suspense } from "react";
import LoginView from "@/components/auth/LoginView";

export const metadata = {
  title: "เข้าสู่ระบบด้วย Google · PuffyTrip",
  description: "เข้าสู่ระบบ PuffyTrip ด้วยบัญชี Google เพื่อวางแผนเที่ยวกับแก๊งเพื่อน",
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" aria-busy="true" />}>
      <LoginView />
    </Suspense>
  );
}
