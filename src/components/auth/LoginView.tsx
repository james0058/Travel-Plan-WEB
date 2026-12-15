"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle } from "lucide-react";
import BrownDoorLogoutButton from "@/components/auth/BrownDoorLogoutButton";
import ThemedIcon from "@/components/ui/ThemedIcon";
import ThemeSwitchButton from "@/components/ui/ThemeSwitchButton";
import { triggerFloralPortalNavigation } from "@/components/auth/FloralPortalTransition";
import {
  CloudMascot,
  PlaneMascot,
  SparkleDecor,
  TravelBearMascot,
} from "@/components/cartoon/Mascots";
import { isAdminEmail, useTripAppStore } from "@/lib/store/trip-store";

export default function LoginView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  const nextPath = rawNext || "/";

  const { ready, currentUser, googleClientId, loginWithGoogleOAuth, signOut } =
    useTripAppStore();

  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const handlingLoginPortalRef = useRef(false);

  const isCurrentAdmin = isAdminEmail(currentUser?.email);
  const isDeepLinkNext = Boolean(
    rawNext && rawNext !== "/" && rawNext !== "/admin" && rawNext !== "/login"
  );

  useEffect(() => {
    if (
      !ready ||
      !currentUser ||
      isAuthenticating ||
      isNavigating ||
      handlingLoginPortalRef.current
    ) {
      return;
    }
    if (!isCurrentAdmin || isDeepLinkNext) {
      router.replace(nextPath);
    }
  }, [
    ready,
    currentUser,
    isAuthenticating,
    isNavigating,
    isCurrentAdmin,
    isDeepLinkNext,
    router,
    nextPath,
  ]);

  const navigateWithPortal = (target: string) => {
    if (handlingLoginPortalRef.current || isNavigating) return;
    handlingLoginPortalRef.current = true;
    setIsNavigating(true);
    triggerFloralPortalNavigation({
      mode: "enter",
      onNavigate: () => {
        router.replace(target);
      },
    });
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    if (!googleClientId) {
      setAuthError("ยังไม่ได้ตั้งค่า Google Client ID");
      return;
    }

    setIsAuthenticating(true);
    handlingLoginPortalRef.current = true;
    try {
      const user = await loginWithGoogleOAuth();
      if (!isAdminEmail(user.email) || isDeepLinkNext) {
        setIsNavigating(true);
        triggerFloralPortalNavigation({
          mode: "enter",
          onNavigate: () => {
            router.replace(nextPath);
          },
        });
      } else {
        handlingLoginPortalRef.current = false;
      }
    } catch (err) {
      handlingLoginPortalRef.current = false;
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
    <div className="min-h-[calc(100vh-56px)] flex items-center justify-center p-4 sm:p-6">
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
          <div className="absolute top-4 right-4">
            <ThemeSwitchButton />
          </div>
        </div>

        {authError && (
          <div className="p-3 rounded-2xl bg-[#FFE3EC] border-2 border-[#FF8FAB] text-xs text-[#9D2B54] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <p>{authError}</p>
          </div>
        )}

        {ready && currentUser && isCurrentAdmin && !isAuthenticating && !isDeepLinkNext ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#FFF9F0] border-2 border-[#FFD6E8]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.displayName}
                className="w-11 h-11 rounded-full border-2 border-[#FF8FAB] shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <p className="text-sm font-extrabold text-[#4A3B52] truncate">
                    {currentUser.displayName}
                  </p>
                  <span className="px-2 py-0.5 rounded-full bg-[#EDE2FF] text-[#5B328A] border border-[#B185DB] text-[10px] font-extrabold">
                    Admin
                  </span>
                </div>
                <p className="text-xs text-[#7D6B88] truncate">
                  {currentUser.email}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={isNavigating}
                onClick={() => navigateWithPortal("/")}
                className="cartoon-btn p-4 rounded-2xl bg-gradient-to-br from-[#FFF0F6] to-[#D6EEFF] border-2 border-[#7CC6FE] shadow-[0_4px_0_#7CC6FE] flex flex-col items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:pointer-events-none"
              >
                <div className="w-11 h-11 rounded-2xl bg-white border-2 border-[#BCE0FD] flex items-center justify-center">
                  <ThemedIcon name="nav-trip" className="w-8 h-8 object-contain" />
                </div>
                <span className="text-sm font-extrabold text-[#4A3B52]">
                  ไปหน้า Trip
                </span>
              </button>

              <button
                type="button"
                disabled={isNavigating}
                onClick={() => navigateWithPortal("/admin")}
                className="cartoon-btn p-4 rounded-2xl bg-gradient-to-br from-[#EDE2FF] to-[#FFF3B0] border-2 border-[#B185DB] shadow-[0_4px_0_#B185DB] flex flex-col items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:pointer-events-none"
              >
                <div className="w-11 h-11 rounded-2xl bg-white border-2 border-[#D8B4FE] flex items-center justify-center">
                  <ThemedIcon name="nav-admin" className="w-8 h-8 object-contain" />
                </div>
                <span className="text-sm font-extrabold text-[#4A3B52]">
                  เข้าหน้า Admin
                </span>
              </button>
            </div>

            <div className="flex justify-center pt-1">
              <BrownDoorLogoutButton
                onSignOut={async () => {
                  await signOut();
                }}
              />
            </div>
          </div>
        ) : (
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
        )}
      </div>
    </div>
  );
}
