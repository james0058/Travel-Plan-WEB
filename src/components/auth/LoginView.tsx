"use client";

import React, { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle } from "lucide-react";
import {
  CloudMascot,
  PlaneMascot,
  SparkleDecor,
  TravelBearMascot,
} from "@/components/cartoon/Mascots";
import { useTripAppStore } from "@/lib/store/trip-store";

export default function LoginView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";

  const { ready, currentUser, googleClientId, loginWithGoogleOAuth } =
    useTripAppStore();

  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (ready && currentUser) {
      router.replace(nextPath);
    }
  }, [ready, currentUser, router, nextPath]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    if (!googleClientId) {
      setAuthError("ยังไม่ได้ตั้งค่า Google Client ID");
      return;
    }

    setIsAuthenticating(true);
    try {
      await loginWithGoogleOAuth();
      router.replace(nextPath);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถเชื่อมต่อ Google ได้ กรุณาลองใหม่"
      );
    } finally {
      setIsAuthenticating(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="cartoon-card w-full max-w-md p-6 sm:p-8 bg-white/95 space-y-6 animate-pop-in">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex items-center gap-2">
            <CloudMascot className="w-12 h-8" />
            <TravelBearMascot className="w-20 h-20" />
            <PlaneMascot className="w-10 h-10" />
          </div>

          <div className="flex items-center gap-1.5">
            <h1 className="text-2xl font-extrabold text-[#4A3B52]">
              Puffy<span className="text-[#FF5D8F]">Trip</span>
            </h1>
            <SparkleDecor className="w-5 h-5" />
          </div>
        </div>

        {authError && (
          <div className="p-3 rounded-2xl bg-[#FFE3EC] border-2 border-[#FF8FAB] text-xs text-[#9D2B54] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <p>{authError}</p>
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={isAuthenticating}
          className="cartoon-btn w-full py-3.5 px-4 rounded-2xl bg-white hover:bg-[#FFF9F0] text-[#4A3B52] font-extrabold text-sm border-2 border-[#D6EEFF] shadow-[0_4px_0_#BCE0FD] flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60"
        >
          {isAuthenticating ? (
            <>
              <span className="w-4 h-4 border-2 border-[#FF8FAB] border-t-transparent rounded-full animate-spin" />
              <span>กำลังเข้าสู่ระบบ...</span>
            </>
          ) : (
            <>
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>เข้าสู่ระบบด้วย Google</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
