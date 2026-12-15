"use client";

import React, { useEffect, useRef } from "react";
import { useTheme } from "@/lib/theme/theme-provider";

export default function DarkAmbientBackdrop() {
  const { isDark } = useTheme();
  const scrollBeamRef = useRef<HTMLDivElement | null>(null);
  const scrollGlowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isDark) return;
    let rafId = 0;

    const updateScroll = () => {
      rafId = 0;
      const y = window.scrollY || 0;
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const progress = Math.min(1, Math.max(0, y / maxScroll));

      if (scrollBeamRef.current) {
        const tx = -28 + progress * 56;
        const ty = -18 + progress * 42;
        scrollBeamRef.current.style.transform = `translate3d(${tx}%, ${ty}%, 0) rotate(-32deg)`;
        scrollBeamRef.current.style.opacity = String(0.28 + Math.sin(progress * Math.PI) * 0.28);
      }

      if (scrollGlowRef.current) {
        const gy = -12 + progress * 34;
        scrollGlowRef.current.style.transform = `translate3d(0, ${gy}%, 0)`;
      }
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateScroll);
      }
    };

    updateScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isDark]);

  if (!isDark) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none overflow-hidden"
    >
      {/* Layer 1: Diagonal Ribbed Dark Carbon Texture & Studio Gradient */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: [
            "repeating-linear-gradient(-45deg, rgba(255,255,255,0.065) 0px, rgba(255,255,255,0.065) 1px, transparent 1px, transparent 3px, rgba(0,0,0,0.5) 3px, rgba(0,0,0,0.5) 4px)",
            "linear-gradient(155deg, #2C3037 0%, #191B20 40%, #0B0C0E 76%, #050507 100%)",
          ].join(", "),
        }}
      />

      {/* Layer 2: Continuous Ambient Studio Light & Shadow Drift */}
      <div
        className="animate-dark-ambient-light absolute -top-[20%] -left-[15%] w-[85vw] h-[75vh] rounded-full"
        style={{
          background:
            "radial-gradient(circle at center, rgba(226, 232, 240, 0.14) 0%, rgba(148, 163, 184, 0.05) 42%, transparent 72%)",
          willChange: "transform, opacity",
        }}
      />
      <div
        className="animate-dark-ambient-shadow absolute -bottom-[25%] -right-[15%] w-[90vw] h-[80vh] rounded-full"
        style={{
          background:
            "radial-gradient(circle at center, rgba(0, 0, 0, 0.72) 0%, rgba(5, 6, 8, 0.35) 50%, transparent 75%)",
          willChange: "transform, opacity",
        }}
      />

      {/* Layer 3: 60fps Scroll-Reactive Metallic Light Sweep */}
      <div
        ref={scrollGlowRef}
        className="absolute inset-x-0 top-0 h-[65vh]"
        style={{
          background:
            "radial-gradient(ellipse 65% 45% at 50% 25%, rgba(255, 255, 255, 0.07) 0%, transparent 70%)",
          willChange: "transform",
        }}
      />
      <div
        ref={scrollBeamRef}
        className="absolute -inset-x-[35%] top-[10%] h-[42vh]"
        style={{
          background:
            "linear-gradient(180deg, transparent 0%, rgba(241, 245, 249, 0.11) 48%, rgba(255, 255, 255, 0.04) 60%, transparent 100%)",
          willChange: "transform, opacity",
        }}
      />
    </div>
  );
}
