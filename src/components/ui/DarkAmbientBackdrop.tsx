"use client";

import React, { useEffect, useRef } from "react";
import { useTheme } from "@/lib/theme/theme-provider";

export default function DarkAmbientBackdrop() {
  const { isDark } = useTheme();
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

      if (scrollGlowRef.current) {
        const ty = -10 + progress * 48;
        scrollGlowRef.current.style.transform = `translate3d(0, ${ty}%, 0)`;
        scrollGlowRef.current.style.opacity = String(0.75 + Math.sin(progress * Math.PI) * 0.25);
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

      {/* Layer 2: Static Natural Edge & Bottom Studio Vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 110% 90% at 50% 15%, transparent 35%, rgba(0, 0, 0, 0.68) 100%)",
        }}
      />

      {/* Layer 3: Subtle Wide Ambient Studio Sheen (edge-less) */}
      <div
        className="animate-dark-ambient-light absolute -top-[18%] -left-[10%] w-[120vw] h-[75vh]"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(226, 232, 240, 0.075) 0%, rgba(148, 163, 184, 0.025) 45%, transparent 72%)",
          willChange: "transform, opacity",
        }}
      />

      {/* Layer 4: 60fps Scroll-Reactive Soft Studio Reflection (edge-less) */}
      <div
        ref={scrollGlowRef}
        className="absolute inset-x-0 top-0 h-[55vh]"
        style={{
          background:
            "radial-gradient(ellipse 85% 45% at 50% 50%, rgba(241, 245, 249, 0.085) 0%, transparent 72%)",
          willChange: "transform, opacity",
        }}
      />
    </div>
  );
}
