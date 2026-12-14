"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Key,
  Lock,
  Settings,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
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

  const {
    googleClientId,
    setGoogleClientId,
    loginWithGoogleOAuth,
    loginWithManualGoogle,
  } = useTripAppStore();

  const [origin, setOrigin] = useState("http://localhost:3200");
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [inputClientId, setInputClientId] = useState(googleClientId || "");
  const [copiedOrigin, setCopiedOrigin] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");

  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [showDirectLogin, setShowDirectLogin] = useState(false);
  const [directEmail, setDirectEmail] = useState("");
  const [directName, setDirectName] = useState("");
  const [isDirectLoading, setIsDirectLoading] = useState(false);

  useEffect(() => {
    Promise.resolve().then(() => {
      if (typeof window !== "undefined") {
        setOrigin(window.location.origin);
      }
    });
  }, []);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    if (!googleClientId) {
      setShowSetupModal(true);
      return;
    }

    setIsAuthenticating(true);
    try {
      await loginWithGoogleOAuth();
      router.push(nextPath);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "เกิดข้อผิดพลาดในการเชื่อมต่อ Google OAuth (ตรวจสอบ Authorized JavaScript origins ใน Google Cloud Console หรือใช้โหมดอีเมลด้านล่าง)";
      setAuthError(msg);
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleDirectSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directEmail.trim() || !directEmail.includes("@")) {
      setAuthError("กรุณาระบุอีเมล Google ที่ถูกต้อง");
      return;
    }
    setIsDirectLoading(true);
    setAuthError(null);
    try {
      await loginWithManualGoogle({
        email: directEmail,
        name: directName,
      });
      router.push(nextPath);
    } finally {
      setIsDirectLoading(false);
    }
  };

  const handleSaveClientId = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = inputClientId.trim();
    if (!cleanId.includes(".apps.googleusercontent.com")) {
      setSaveMessage("รูปแบบไม่ถูกต้อง: ต้องลงท้ายด้วย .apps.googleusercontent.com");
      return;
    }
    setGoogleClientId(cleanId);
    setSaveMessage("บันทึก Client ID เรียบร้อย! พร้อมใช้งานแล้ว ✨");
    setTimeout(() => {
      setShowSetupModal(false);
      setSaveMessage("");
    }, 1000);
  };

  return (
    <div className="min-h-screen flex flex-col justify-between p-4 sm:p-6">
      {/* Header */}
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <Link
          href="/"
          className="cartoon-btn px-3.5 py-1.5 rounded-full bg-white border-2 border-[#BCE0FD] text-xs font-bold text-[#075985] flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          กลับหน้าหลัก
        </Link>

        <div className="flex items-center gap-2">
          {googleClientId ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DCFCE7] border-2 border-[#6EE7B7] text-[11px] font-bold text-[#166534]">
              <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse" />
              Google OAuth พร้อมใช้งาน
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setInputClientId(googleClientId || "");
              setShowSetupModal(true);
            }}
            className="px-3 py-1 rounded-full bg-white border-2 border-[#EDE2FF] text-[11px] font-bold text-[#5B328A] flex items-center gap-1 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            ตั้งค่า Client ID
          </button>
        </div>
      </header>

      {/* Main Card */}
      <main className="flex-1 flex items-center justify-center py-6">
        <div className="cartoon-card w-full max-w-md p-6 sm:p-8 bg-white/95 space-y-5 animate-pop-in">
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="flex items-center gap-2">
              <CloudMascot className="w-12 h-8" />
              <TravelBearMascot className="w-20 h-20" />
              <PlaneMascot className="w-10 h-10" />
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#EDE2FF] text-[#5B328A] border border-[#B185DB]">
              <Lock className="w-3 h-3" />
              เข้าสู่ระบบอย่างปลอดภัยด้วยบัญชี Google
            </span>

            <div className="flex items-center gap-1.5">
              <h1 className="text-2xl font-extrabold text-[#4A3B52]">
                เข้าสู่ระบบ Puffy<span className="text-[#FF5D8F]">Trip</span>
              </h1>
              <SparkleDecor className="w-5 h-5" />
            </div>
            <p className="text-xs text-[#6E5A78]">
              ล็อกอินเพื่อสร้างแพลนเที่ยว ชวนเพื่อน Request เข้าทริป และปักหมุดแผนที่ร่วมกัน
            </p>
          </div>

          {authError && (
            <div className="p-3 rounded-2xl bg-[#FFE3EC] border-2 border-[#FF8FAB] text-xs text-[#9D2B54] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">ไม่สามารถเข้าสู่ระบบ Google Pop-up ได้</p>
                <p className="text-[11px] mt-0.5">{authError}</p>
              </div>
            </div>
          )}

          {/* Primary Google Sign-In Button */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isAuthenticating}
            className="cartoon-btn w-full py-3.5 px-4 rounded-2xl bg-white hover:bg-[#FFF9F0] text-[#4A3B52] font-extrabold text-sm border-2 border-[#D6EEFF] shadow-[0_4px_0_#BCE0FD] flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60"
          >
            {isAuthenticating ? (
              <>
                <span className="w-4 h-4 border-2 border-[#FF8FAB] border-t-transparent rounded-full animate-spin" />
                <span>กำลังเชื่อมต่อไปยัง Google...</span>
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
                <span>เข้าสู่ระบบด้วย Google (Sign in with Google)</span>
              </>
            )}
          </button>

          {/* Direct Email / Quick Login */}
          <div>
            <button
              type="button"
              onClick={() => setShowDirectLogin((v) => !v)}
              className="w-full flex items-center justify-center gap-1.5 text-xs font-bold text-[#6E5A78] hover:text-[#FF5D8F] py-1 cursor-pointer"
            >
              <span>หรือ เข้าสู่ระบบด่วนด้วยอีเมล Google</span>
              {showDirectLogin ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {showDirectLogin && (
              <form
                onSubmit={handleDirectSignIn}
                className="mt-2.5 p-3.5 rounded-2xl bg-[#FFF6FA] border-2 border-[#FFD6E8] space-y-2.5"
              >
                <input
                  type="email"
                  required
                  value={directEmail}
                  onChange={(e) => setDirectEmail(e.target.value)}
                  placeholder="your.email@gmail.com"
                  className="w-full px-3 py-2 rounded-xl bg-white border-2 border-[#F0D9E8] text-xs"
                />
                <input
                  type="text"
                  value={directName}
                  onChange={(e) => setDirectName(e.target.value)}
                  placeholder="ชื่อเล่นที่แสดงในทริป (ไม่บังคับ)"
                  className="w-full px-3 py-2 rounded-xl bg-white border-2 border-[#F0D9E8] text-xs"
                />
                <button
                  type="submit"
                  disabled={isDirectLoading}
                  className="cartoon-btn w-full py-2 rounded-xl bg-[#FF8FAB] text-white text-xs font-bold border-2 border-[#E05780] shadow-[0_2px_0_#E05780] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  เข้าใช้งานด้วยบัญชีนี้
                </button>
              </form>
            )}
          </div>

          <div className="pt-2 border-t border-dashed border-[#F0D9E8] flex items-center justify-center gap-3 text-[11px] font-semibold text-[#7A6685]">
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" />
              Google OAuth 2.0
            </span>
            <span>•</span>
            <span>Cloudflare D1 Sync</span>
          </div>
        </div>
      </main>

      <footer className="text-center text-[11px] text-[#8C7A96]">
        PuffyTrip Pastel Travel Planner ✈️🌸
      </footer>

      {/* Google OAuth Setup Modal */}
      {showSetupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#4A3B52]/40 backdrop-blur-sm">
          <div className="cartoon-card w-full max-w-md bg-white p-5 space-y-4 animate-pop-in">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#4A3B52] flex items-center gap-1.5">
                <Key className="w-4 h-4 text-[#FF8FAB]" />
                ตั้งค่า Google OAuth Client ID
              </h2>
              <button
                type="button"
                onClick={() => setShowSetupModal(false)}
                className="p-1.5 rounded-full bg-[#FFE3EC] text-[#9D2B54] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-[#EEF7FF] border border-[#BCE0FD] text-xs space-y-1.5">
              <p className="font-bold text-[#075985]">
                Origin ปัจจุบัน (ใส่ใน Google Cloud Console):
              </p>
              <div className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-xl border border-[#BCE0FD]">
                <code className="font-mono text-[11px] text-[#075985]">{origin}</code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(origin);
                    setCopiedOrigin(true);
                    setTimeout(() => setCopiedOrigin(false), 1800);
                  }}
                  className="text-[11px] font-bold text-[#075985] flex items-center gap-1 cursor-pointer"
                >
                  {copiedOrigin ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedOrigin ? "คัดลอกแล้ว" : "คัดลอก"}
                </button>
              </div>
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#075985] underline"
              >
                เปิด Google Cloud Console
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <form onSubmit={handleSaveClientId} className="space-y-2.5">
              <input
                type="text"
                required
                value={inputClientId}
                onChange={(e) => setInputClientId(e.target.value)}
                placeholder="xxx.apps.googleusercontent.com"
                className="w-full px-3 py-2 rounded-xl border-2 border-[#F0D9E8] text-xs font-mono"
              />
              {saveMessage && (
                <p className="text-xs font-bold text-[#15803D]">{saveMessage}</p>
              )}
              <button
                type="submit"
                className="cartoon-btn w-full py-2 rounded-xl bg-[#7CC6FE] text-white text-xs font-bold border-2 border-[#3B9AE1] cursor-pointer"
              >
                บันทึก Client ID
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
