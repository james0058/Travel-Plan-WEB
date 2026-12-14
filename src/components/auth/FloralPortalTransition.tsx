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
 * Triggers a silky-smooth 60fps Canvas 3D Floral Warp Tunnel + page zoom transition
 * across route navigations (both Login -> Home/Admin and Logout -> Login).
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

const FLOWER_COLORS = [
  { petal: "#FF8FAB", inner: "#FFD6E8", center: "#FFF3B0" },
  { petal: "#FFB3C6", inner: "#FFE5EC", center: "#FFE066" },
  { petal: "#D8B4FE", inner: "#F3E8FF", center: "#FFF9F0" },
  { petal: "#93C5FD", inner: "#E0F2FE", center: "#FFF3B0" },
  { petal: "#FDE68A", inner: "#FEF9C3", center: "#FF8FAB" },
  { petal: "#FDA4AF", inner: "#FFE4E6", center: "#FEF08A" },
];

const STREAK_COLORS = [
  "rgba(255, 143, 171, 0.55)",
  "rgba(255, 209, 102, 0.5)",
  "rgba(177, 133, 219, 0.5)",
  "rgba(124, 198, 254, 0.5)",
  "rgba(255, 255, 255, 0.75)",
];

function createFlowerSprites(): HTMLCanvasElement[] {
  return FLOWER_COLORS.map((pal) => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");
    if (!ctx) return c;

    ctx.translate(32, 32);

    // 5 outer petals
    ctx.fillStyle = pal.petal;
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(0, -14, 7.6, 11.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5 inner soft highlight petals
    ctx.fillStyle = pal.inner;
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(0, -11, 4.2, 6.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Flower center
    ctx.fillStyle = pal.center;
    ctx.beginPath();
    ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath();
    ctx.arc(-1.6, -1.6, 2.2, 0, Math.PI * 2);
    ctx.fill();

    return c;
  });
}

function createCoreGlowSprite(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 128);
  g.addColorStop(0, "rgba(255, 255, 255, 0.98)");
  g.addColorStop(0.28, "rgba(255, 243, 176, 0.85)");
  g.addColorStop(0.56, "rgba(255, 214, 232, 0.52)");
  g.addColorStop(0.82, "rgba(237, 226, 255, 0.18)");
  g.addColorStop(1, "rgba(255, 249, 240, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return c;
}

interface FlowerParticle {
  angle: number;
  baseRadius: number;
  z: number;
  speed: number;
  swirl: number;
  selfSpin: number;
  selfAngle: number;
  baseSize: number;
  spriteIdx: number;
}

interface WarpStreak {
  angle: number;
  z: number;
  speed: number;
  len: number;
  color: string;
  width: number;
}

export default function FloralPortalTransition() {
  const [phase, setPhase] = useState<"idle" | "warping" | "revealing">("idle");
  const [mode, setMode] = useState<FloralPortalMode>("enter");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stagePhaseRef = useRef<"warping" | "jump" | "revealing">("warping");
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const clearTimers = () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id);
      }
      timersRef.current = [];
    };

    const getStage = () => document.getElementById("puffytrip-stage");

    const resetStage = () => {
      const stage = getStage();
      if (!stage) return;
      stage.style.transition = "";
      stage.style.transform = "";
      stage.style.opacity = "";
      stage.style.willChange = "";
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
      stagePhaseRef.current = "warping";
      setPhase("warping");
      playFloralPortalSound(detail.mode);

      // 1. Zoom current page into the warp portal smoothly
      const stage = getStage();
      if (stage) {
        stage.style.willChange = "transform, opacity";
        stage.style.transition =
          "transform 420ms cubic-bezier(0.55, 0.05, 0.85, 0.35), opacity 380ms ease-in";
        window.requestAnimationFrame(() => {
          stage.style.transform = "scale(1.16)";
          stage.style.opacity = "0.08";
        });
      }

      // 2. Peak warp jump: swap route behind peak bloom, prepare new page zoomed-back
      const jumpTimer = window.setTimeout(async () => {
        stagePhaseRef.current = "jump";
        const sJump = getStage();
        if (sJump) {
          sJump.style.transition = "none";
          sJump.style.transform = "scale(0.84)";
          sJump.style.opacity = "0";
        }

        try {
          await detail.onNavigate?.();
        } finally {
          // 3. Give Next.js 160ms to mount the destination view, then warp-zoom INTO it
          const revealTimer = window.setTimeout(() => {
            stagePhaseRef.current = "revealing";
            setPhase("revealing");

            window.requestAnimationFrame(() => {
              const sReveal = getStage();
              if (sReveal) {
                sReveal.style.willChange = "transform, opacity";
                sReveal.style.transition =
                  "transform 540ms cubic-bezier(0.16, 1, 0.3, 1), opacity 460ms ease-out";
                sReveal.style.transform = "scale(1)";
                sReveal.style.opacity = "1";
              }
            });

            const doneTimer = window.setTimeout(() => {
              resetStage();
              setPhase("idle");
              activePortalRunning = false;
            }, 560);
            timersRef.current.push(doneTimer);
          }, 170);
          timersRef.current.push(revealTimer);
        }
      }, 430);

      timersRef.current.push(jumpTimer);
    };

    window.addEventListener(PORTAL_EVENT_NAME, handler);
    return () => {
      window.removeEventListener(PORTAL_EVENT_NAME, handler);
      clearTimers();
      resetStage();
      activePortalRunning = false;
    };
  }, []);

  // 60/120fps Canvas Floral Warp Tunnel loop
  useEffect(() => {
    if (phase === "idle") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const sprites = createFlowerSprites();
    const coreGlow = createCoreGlowSprite();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const particles: FlowerParticle[] = Array.from({ length: 88 }, (_, i) => ({
      angle: (i * 2.39996) % (Math.PI * 2), // Golden-angle spiral distribution
      baseRadius: 58 + (i % 7) * 34 + Math.random() * 22,
      z: 0.25 + (i / 88) * 2.15,
      speed: 0.95 + Math.random() * 0.75,
      swirl: (mode === "enter" ? 1 : -1) * (1.8 + Math.random() * 1.4),
      selfSpin: (Math.random() > 0.5 ? 1 : -1) * (2.2 + Math.random() * 2.6),
      selfAngle: Math.random() * Math.PI * 2,
      baseSize: 22 + Math.random() * 16,
      spriteIdx: i % sprites.length,
    }));

    const streaks: WarpStreak[] = Array.from({ length: 30 }, (_, i) => ({
      angle: (i / 30) * Math.PI * 2 + Math.random() * 0.15,
      z: 0.2 + Math.random() * 2.0,
      speed: 2.2 + Math.random() * 1.4,
      len: 0.18 + Math.random() * 0.25,
      color: STREAK_COLORS[i % STREAK_COLORS.length],
      width: 1.5 + Math.random() * 2.2,
    }));

    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    const tick = (now: number) => {
      const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      const w = window.innerWidth;
      const h = window.innerHeight;
      const cx = w * 0.5;
      const cy = h * 0.5;

      const st = stagePhaseRef.current;
      const warpAccel =
        st === "jump"
          ? 3.1
          : st === "revealing"
            ? 2.6
            : 1.15 + Math.min(1.6, elapsed * 3.2);

      ctx.clearRect(0, 0, w, h);

      // Soft pastel warp backdrop
      const bgAlpha = st === "revealing" ? 0.55 : 0.78;
      ctx.fillStyle = `rgba(255, 245, 250, ${bgAlpha})`;
      ctx.fillRect(0, 0, w, h);

      // Glowing portal tunnel center
      const coreScale =
        st === "jump" ? Math.max(w, h) * 0.88 : Math.min(w, h) * (0.45 + elapsed * 0.35);
      ctx.drawImage(
        coreGlow,
        cx - coreScale * 0.5,
        cy - coreScale * 0.5,
        coreScale,
        coreScale
      );

      // Radial pastel warp lines
      for (const s of streaks) {
        s.z -= dt * s.speed * warpAccel;
        if (s.z <= 0.12) {
          if (st === "revealing") continue;
          s.z = 2.0 + Math.random() * 0.4;
        }
        const nearProj = 1 / s.z;
        const farProj = 1 / (s.z + s.len * warpAccel);
        const r1 = 220 * nearProj;
        const r2 = 220 * farProj;
        const cos = Math.cos(s.angle);
        const sin = Math.sin(s.angle);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = Math.min(5, s.width * nearProj * 0.7);
        ctx.beginPath();
        ctx.moveTo(cx + cos * r2, cy + sin * r2);
        ctx.lineTo(cx + cos * r1, cy + sin * r1);
        ctx.stroke();
      }

      // 3D Swirling Floral Vortex Petals
      for (const p of particles) {
        p.z -= dt * p.speed * warpAccel;
        if (p.z <= 0.14) {
          if (st === "revealing") continue;
          p.z = 2.15 + Math.random() * 0.35;
        }
        const invZ = 1 / p.z;
        p.angle += dt * p.swirl * (0.65 + invZ * 0.45);
        p.selfAngle += dt * p.selfSpin;

        const r = p.baseRadius * invZ;
        const px = cx + Math.cos(p.angle) * r;
        const py = cy + Math.sin(p.angle) * r;
        const size = p.baseSize * invZ;

        if (px < -size || px > w + size || py < -size || py > h + size) {
          continue;
        }

        const alpha =
          p.z > 1.9
            ? Math.max(0, (2.4 - p.z) * 2)
            : p.z < 0.28
              ? Math.max(0, (p.z - 0.14) * 7)
              : 1;

        if (alpha <= 0.02) continue;

        ctx.save();
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.translate(px, py);
        ctx.rotate(p.selfAngle);
        const sprite = sprites[p.spriteIdx];
        ctx.drawImage(sprite, -size * 0.5, -size * 0.5, size, size);
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [phase, mode]);

  if (phase === "idle") return null;

  return (
    <div
      className={`fixed inset-0 z-[9999] overflow-hidden transition-opacity duration-[520ms] ease-out ${
        phase === "revealing"
          ? "opacity-0 pointer-events-none"
          : "opacity-100 pointer-events-auto"
      }`}
      aria-live="polite"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
      <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
        <div
          className={`px-5 py-2 rounded-full bg-white/90 border-2 border-[#FF8FAB] shadow-md transition-transform duration-300 ${
            phase === "revealing" ? "scale-125 opacity-0" : "scale-100 opacity-100"
          }`}
        >
          <span className="text-sm sm:text-base font-extrabold text-[#6B2150] whitespace-nowrap">
            {mode === "enter" ? "🌸 กำลังวาปเข้าสู่ PuffyTrip..." : "🌸 กำลังวาปออกจากระบบ..."}
          </span>
        </div>
      </div>
    </div>
  );
}
