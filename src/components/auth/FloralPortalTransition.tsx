"use client";

import React, { useEffect, useRef, useState } from "react";
import { playFloralPortalSound } from "@/lib/utils/map-sound";

export type FloralPortalMode = "enter" | "exit";

interface PortalTriggerDetail {
  mode: FloralPortalMode;
  onNavigate?: () => void | Promise<void>;
}

const PORTAL_EVENT_NAME = "puffytrip:floral-portal";

let activePortalRunning = false;

/**
 * Triggers the full-screen Floral Vortex Portal animation across route transitions,
 * then gently fades out after navigation completes.
 */
export function triggerFloralPortalNavigation({
  mode,
  onNavigate,
}: PortalTriggerDetail): void {
  if (typeof window === "undefined") {
    void onNavigate?.();
    return;
  }
  window.dispatchEvent(
    new CustomEvent<PortalTriggerDetail>(PORTAL_EVENT_NAME, {
      detail: { mode, onNavigate },
    })
  );
}

interface PetalNode {
  id: number;
  ring: "inner" | "mid" | "outer";
  angleDeg: number;
  radiusPx: number;
  sizePx: number;
  petalColor: string;
  centerColor: string;
  rotationDeg: number;
}

const FLOWER_PALETTE = [
  { petal: "#FF8FAB", center: "#FFF3B0" },
  { petal: "#FFB3C6", center: "#FFE066" },
  { petal: "#FFD6E8", center: "#FF8FAB" },
  { petal: "#D8B4FE", center: "#FFF9F0" },
  { petal: "#BAE6FD", center: "#FFF3B0" },
  { petal: "#FDE68A", center: "#FB7185" },
];

const PETAL_NODES: PetalNode[] = [
  // Inner spiral (8 flowers)
  ...Array.from({ length: 8 }, (_, i) => {
    const pal = FLOWER_PALETTE[i % FLOWER_PALETTE.length];
    return {
      id: i,
      ring: "inner" as const,
      angleDeg: i * 45 + 10,
      radiusPx: 72 + (i % 2) * 14,
      sizePx: 26 + (i % 3) * 4,
      petalColor: pal.petal,
      centerColor: pal.center,
      rotationDeg: i * 25,
    };
  }),
  // Mid spiral (14 flowers)
  ...Array.from({ length: 14 }, (_, i) => {
    const pal = FLOWER_PALETTE[(i + 2) % FLOWER_PALETTE.length];
    return {
      id: 100 + i,
      ring: "mid" as const,
      angleDeg: i * (360 / 14) + 18,
      radiusPx: 148 + (i % 3) * 18,
      sizePx: 30 + (i % 3) * 6,
      petalColor: pal.petal,
      centerColor: pal.center,
      rotationDeg: i * 32,
    };
  }),
  // Outer swirl (20 flowers)
  ...Array.from({ length: 20 }, (_, i) => {
    const pal = FLOWER_PALETTE[(i + 4) % FLOWER_PALETTE.length];
    return {
      id: 200 + i,
      ring: "outer" as const,
      angleDeg: i * 18,
      radiusPx: 235 + (i % 4) * 26,
      sizePx: 34 + (i % 4) * 6,
      petalColor: pal.petal,
      centerColor: pal.center,
      rotationDeg: i * 21,
    };
  }),
];

function CuteBlossom({
  size,
  petalColor,
  centerColor,
  rotation,
}: {
  size: number;
  petalColor: string;
  centerColor: string;
  rotation: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      style={{ transform: `rotate(${rotation}deg)` }}
      className="drop-shadow-[0_2px_6px_rgba(255,143,171,0.45)]"
      aria-hidden="true"
    >
      <g fill={petalColor}>
        <ellipse cx="20" cy="9" rx="6.2" ry="8.4" />
        <ellipse cx="30.5" cy="16.5" rx="6.2" ry="8.4" transform="rotate(72 20 20)" />
        <ellipse cx="26.5" cy="29" rx="6.2" ry="8.4" transform="rotate(144 20 20)" />
        <ellipse cx="13.5" cy="29" rx="6.2" ry="8.4" transform="rotate(216 20 20)" />
        <ellipse cx="9.5" cy="16.5" rx="6.2" ry="8.4" transform="rotate(288 20 20)" />
      </g>
      <circle cx="20" cy="20" r="5.5" fill={centerColor} />
      <circle cx="20" cy="20" r="2.2" fill="#FFFFFF" opacity="0.7" />
    </svg>
  );
}

export default function FloralPortalTransition() {
  const [phase, setPhase] = useState<"idle" | "entering" | "fading">("idle");
  const [mode, setMode] = useState<FloralPortalMode>("enter");
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const clearTimers = () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id);
      }
      timersRef.current = [];
    };

    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<PortalTriggerDetail>;
      const detail = custom.detail || { mode: "enter" };
      if (activePortalRunning) {
        void detail.onNavigate?.();
        return;
      }
      activePortalRunning = true;
      clearTimers();

      setMode(detail.mode);
      setPhase("entering");
      playFloralPortalSound(detail.mode);

      // At peak of the swirling floral vortex, perform navigation / signOut
      const navTimer = window.setTimeout(async () => {
        try {
          await detail.onNavigate?.();
        } finally {
          // Then smoothly fade out ("แล้วค่อยๆ จาง")
          const fadeTimer = window.setTimeout(() => {
            setPhase("fading");
            const doneTimer = window.setTimeout(() => {
              setPhase("idle");
              activePortalRunning = false;
            }, 560);
            timersRef.current.push(doneTimer);
          }, 160);
          timersRef.current.push(fadeTimer);
        }
      }, 540);

      timersRef.current.push(navTimer);
    };

    window.addEventListener(PORTAL_EVENT_NAME, handler);
    return () => {
      window.removeEventListener(PORTAL_EVENT_NAME, handler);
      clearTimers();
      activePortalRunning = false;
    };
  }, []);

  if (phase === "idle") return null;

  const isFading = phase === "fading";

  return (
    <div
      className={`fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden transition-all duration-[560ms] ease-out ${
        isFading
          ? "opacity-0 scale-110 pointer-events-none"
          : "opacity-100 scale-100 pointer-events-auto"
      }`}
      style={{
        background:
          "radial-gradient(circle at center, rgba(255,249,240,0.97) 0%, rgba(255,214,232,0.92) 38%, rgba(237,226,255,0.88) 72%, rgba(214,238,255,0.82) 100%)",
        backdropFilter: "blur(6px)",
      }}
      aria-live="polite"
    >
      {/* Glowing portal rings */}
      <div className="relative w-0 h-0 flex items-center justify-center">
        <div
          className="absolute w-32 h-32 rounded-full animate-portal-core"
          style={{
            background:
              "radial-gradient(circle, #FFFFFF 0%, #FFF3B0 45%, #FFD6E8 78%, transparent 100%)",
            boxShadow:
              "0 0 60px 24px rgba(255, 182, 213, 0.65), 0 0 110px 44px rgba(186, 230, 253, 0.55)",
          }}
        />

        {/* Swirling Portal Ring Guides */}
        <div
          className="absolute w-44 h-44 rounded-full border-4 border-dashed border-[#FF8FAB]/60 animate-portal-spin"
          style={{ animationDuration: "1.4s" }}
        />
        <div
          className="absolute w-80 h-80 rounded-full border-4 border-dotted border-[#B185DB]/55 animate-portal-spin-reverse"
          style={{ animationDuration: "2.1s" }}
        />
        <div
          className="absolute w-[32rem] h-[32rem] rounded-full border-[5px] border-dashed border-[#FFD166]/60 animate-portal-spin"
          style={{ animationDuration: "2.8s" }}
        />

        {/* Inner Floral Vortex Arm */}
        <div className="absolute animate-portal-spin" style={{ animationDuration: "1.35s" }}>
          {PETAL_NODES.filter((n) => n.ring === "inner").map((node) => {
            const rad = (node.angleDeg * Math.PI) / 180;
            const x = Math.cos(rad) * node.radiusPx;
            const y = Math.sin(rad) * node.radiusPx;
            return (
              <div
                key={node.id}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${x}px`, top: `${y}px` }}
              >
                <CuteBlossom
                  size={node.sizePx}
                  petalColor={node.petalColor}
                  centerColor={node.centerColor}
                  rotation={node.rotationDeg}
                />
              </div>
            );
          })}
        </div>

        {/* Middle Floral Vortex Arm */}
        <div
          className="absolute animate-portal-spin-reverse"
          style={{ animationDuration: "1.85s" }}
        >
          {PETAL_NODES.filter((n) => n.ring === "mid").map((node) => {
            const rad = (node.angleDeg * Math.PI) / 180;
            const x = Math.cos(rad) * node.radiusPx;
            const y = Math.sin(rad) * node.radiusPx;
            return (
              <div
                key={node.id}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${x}px`, top: `${y}px` }}
              >
                <CuteBlossom
                  size={node.sizePx}
                  petalColor={node.petalColor}
                  centerColor={node.centerColor}
                  rotation={node.rotationDeg}
                />
              </div>
            );
          })}
        </div>

        {/* Outer Floral Vortex Arm */}
        <div className="absolute animate-portal-spin" style={{ animationDuration: "2.4s" }}>
          {PETAL_NODES.filter((n) => n.ring === "outer").map((node) => {
            const rad = (node.angleDeg * Math.PI) / 180;
            const x = Math.cos(rad) * node.radiusPx;
            const y = Math.sin(rad) * node.radiusPx;
            return (
              <div
                key={node.id}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${x}px`, top: `${y}px` }}
              >
                <CuteBlossom
                  size={node.sizePx}
                  petalColor={node.petalColor}
                  centerColor={node.centerColor}
                  rotation={node.rotationDeg}
                />
              </div>
            );
          })}
        </div>

        {/* Center cute portal badge */}
        <div className="relative z-10 px-5 py-2.5 rounded-full bg-white/90 border-2 border-[#FF8FAB] shadow-lg text-center whitespace-nowrap">
          <span className="text-sm sm:text-base font-extrabold text-[#6B2150]">
            {mode === "enter" ? "🌸 กำลังเปิดประตูมิติ PuffyTrip..." : "🌸 กำลังเดินทางออกจากระบบ..."}
          </span>
        </div>
      </div>
    </div>
  );
}
