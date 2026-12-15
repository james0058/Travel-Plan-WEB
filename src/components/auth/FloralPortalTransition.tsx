"use client";

import React, { useEffect, useRef, useState } from "react";
import { playFloralPortalSound } from "@/lib/utils/map-sound";

export type FloralPortalMode = "enter" | "exit";

interface PortalTriggerDetail {
  mode: FloralPortalMode;
  arrivalOnly?: boolean;
  onNavigate?: () => void | Promise<void>;
}

const PORTAL_EVENT_NAME = "puffytrip:floral-portal";
const APP_READY_EVENT_NAME = "puffytrip:app-ready";
let activePortalRunning = false;
let appReadySignaled = false;

export function notifyAppPageReady(): void {
  appReadySignaled = true;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(APP_READY_EVENT_NAME));
  }
}

/**
 * Triggers a silky-smooth GPU-composited + Canvas 3D Floral Warp Tunnel
 * with a clear center window, radial pastel edge gradient, and +0.5s longer (~1.6s) pacing.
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
  "rgba(255, 143, 171, 0.52)",
  "rgba(255, 209, 102, 0.48)",
  "rgba(177, 133, 219, 0.48)",
  "rgba(124, 198, 254, 0.48)",
  "rgba(255, 255, 255, 0.7)",
];

const DARK_STREAK_COLORS = [
  "rgba(241, 245, 249, 0.52)",
  "rgba(203, 213, 225, 0.45)",
  "rgba(148, 163, 184, 0.42)",
  "rgba(100, 116, 139, 0.48)",
  "rgba(255, 255, 255, 0.35)",
];

function createDarkEmberSprites(): HTMLCanvasElement[] {
  const palettes = [
    { outer: "#E2E8F0", inner: "#F8FAFC", core: "#334155" },
    { outer: "#94A3B8", inner: "#CBD5E1", core: "#1E293B" },
    { outer: "#CBD5E1", inner: "#FFFFFF", core: "#0F172A" },
  ];
  return palettes.map((pal) => {
    const c = document.createElement("canvas");
    c.width = 56;
    c.height = 56;
    const ctx = c.getContext("2d");
    if (!ctx) return c;
    ctx.translate(28, 28);
    // Sharp 4-point luxury diamond shard
    ctx.fillStyle = pal.outer;
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(7, -7);
    ctx.lineTo(22, 0);
    ctx.lineTo(7, 7);
    ctx.lineTo(0, 22);
    ctx.lineTo(-7, 7);
    ctx.lineTo(-22, 0);
    ctx.lineTo(-7, -7);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.inner;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(4, -4);
    ctx.lineTo(12, 0);
    ctx.lineTo(4, 4);
    ctx.lineTo(0, 12);
    ctx.lineTo(-4, 4);
    ctx.lineTo(-12, 0);
    ctx.lineTo(-4, -4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pal.core;
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    return c;
  });
}

function createFlowerSprites(): HTMLCanvasElement[] {
  if (typeof document !== "undefined" && document.documentElement.dataset.theme === "dark") {
    return createDarkEmberSprites();
  }
  return FLOWER_COLORS.map((pal) => {
    const c = document.createElement("canvas");
    c.width = 56;
    c.height = 56;
    const ctx = c.getContext("2d");
    if (!ctx) return c;

    ctx.translate(28, 28);

    ctx.fillStyle = pal.petal;
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(0, -12, 6.6, 9.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = pal.inner;
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(0, -9.5, 3.6, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = pal.center;
    ctx.beginPath();
    ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath();
    ctx.arc(-1.4, -1.4, 2, 0, Math.PI * 2);
    ctx.fill();

    return c;
  });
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
  const [portalRunId, setPortalRunId] = useState(0);
  const modeRef = useRef<FloralPortalMode>("enter");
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
      delete document.documentElement.dataset.arrivalPending;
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

      modeRef.current = detail.mode;
      stagePhaseRef.current = "warping";
      setPhase("warping");
      setPortalRunId((id) => id + 1);
      playFloralPortalSound(detail.mode);

      if (detail.arrivalOnly) {
        const sArrival = getStage();
        if (sArrival) {
          sArrival.style.transition = "none";
          sArrival.style.transform = "scale3d(0.94, 0.94, 1)";
          sArrival.style.opacity = "0";
        }

        let minElapsed = false;
        let revealed = false;

        const startReveal = () => {
          if (revealed) return;
          revealed = true;
          window.removeEventListener(APP_READY_EVENT_NAME, onAppReady);
          delete document.documentElement.dataset.arrivalPending;
          stagePhaseRef.current = "revealing";
          setPhase("revealing");

          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              const sReveal = getStage();
              if (sReveal) {
                sReveal.style.willChange = "transform, opacity";
                sReveal.style.transition =
                  "transform 850ms cubic-bezier(0.22, 1, 0.36, 1), opacity 850ms cubic-bezier(0.4, 0, 0.2, 1)";
                sReveal.style.transform = "scale3d(1, 1, 1)";
                sReveal.style.opacity = "1";
              }
            });
          });

          const doneTimer = window.setTimeout(() => {
            resetStage();
            setPhase("idle");
            activePortalRunning = false;
          }, 880);
          timersRef.current.push(doneTimer);
        };

        const onAppReady = () => {
          if (minElapsed) startReveal();
        };
        window.addEventListener(APP_READY_EVENT_NAME, onAppReady);

        const minTimer = window.setTimeout(() => {
          minElapsed = true;
          if (appReadySignaled) startReveal();
        }, 620);
        const maxTimer = window.setTimeout(() => {
          startReveal();
        }, 2500);
        timersRef.current.push(minTimer, maxTimer);
        return;
      }

      // 1. Zoom current page out cleanly on GPU (650ms)
      const stage = getStage();
      if (stage) {
        stage.style.willChange = "transform, opacity";
        stage.style.transition =
          "transform 600ms cubic-bezier(0.45, 0.05, 0.85, 0.4), opacity 520ms ease-in";
        window.requestAnimationFrame(() => {
          stage.style.transform = "scale3d(1.13, 1.13, 1)";
          stage.style.opacity = "0";
        });
      }

      // 2. Navigate while stage is hidden & allow destination DOM to mount cleanly (360ms quiet settle window)
      const jumpTimer = window.setTimeout(async () => {
        stagePhaseRef.current = "jump";
        const sJump = getStage();
        if (sJump) {
          sJump.style.transition = "none";
          sJump.style.transform = "scale3d(0.94, 0.94, 1)";
          sJump.style.opacity = "0";
        }

        try {
          await detail.onNavigate?.();
        } finally {
          // 3. After destination mounts & settles, cross-dissolve warp out & page in (850ms)
          const revealTimer = window.setTimeout(() => {
            delete document.documentElement.dataset.arrivalPending;
            stagePhaseRef.current = "revealing";
            setPhase("revealing");

            window.requestAnimationFrame(() => {
              window.requestAnimationFrame(() => {
                const sReveal = getStage();
                if (sReveal) {
                  sReveal.style.willChange = "transform, opacity";
                  sReveal.style.transition =
                    "transform 850ms cubic-bezier(0.22, 1, 0.36, 1), opacity 850ms cubic-bezier(0.4, 0, 0.2, 1)";
                  sReveal.style.transform = "scale3d(1, 1, 1)";
                  sReveal.style.opacity = "1";
                }
              });
            });

            const doneTimer = window.setTimeout(() => {
              resetStage();
              setPhase("idle");
              activePortalRunning = false;
            }, 880);
            timersRef.current.push(doneTimer);
          }, 360);
          timersRef.current.push(revealTimer);
        }
      }, 640);

      timersRef.current.push(jumpTimer);
    };

    window.addEventListener(PORTAL_EVENT_NAME, handler);

    const shouldAutoWarpPath = (pathname: string) =>
      !pathname.startsWith("/login") &&
      !pathname.startsWith("/auth/callback") &&
      !pathname.startsWith("/recap");

    const triggerArrivalWarp = () => {
      if (!shouldAutoWarpPath(window.location.pathname)) {
        delete document.documentElement.dataset.arrivalPending;
        return;
      }
      if (activePortalRunning) return;
      triggerFloralPortalNavigation({ mode: "enter", arrivalOnly: true });
    };

    const rafId = window.requestAnimationFrame(triggerArrivalWarp);
    const onPageShow = (ev: PageTransitionEvent) => {
      if (ev.persisted) {
        triggerArrivalWarp();
      }
    };
    window.addEventListener("pageshow", onPageShow);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener(PORTAL_EVENT_NAME, handler);
      clearTimers();
      resetStage();
      activePortalRunning = false;
    };
  }, []);

  // Lightweight 1x-DPR Canvas loop: zero gradient fillRect per frame, zero save/restore overhead
  useEffect(() => {
    if (portalRunId === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const sprites = createFlowerSprites();

    let w = window.innerWidth;
    let h = window.innerHeight;
    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.max(1, w);
      canvas.height = Math.max(1, h);
    };
    resize();
    window.addEventListener("resize", resize);

    // 52 lighter-weight flower sprites + 20 speed streaks for locked 60/120fps
    const particles: FlowerParticle[] = Array.from({ length: 52 }, (_, i) => ({
      angle: (i * 2.39996) % (Math.PI * 2),
      baseRadius: 76 + (i % 6) * 42 + Math.random() * 24,
      z: 0.28 + (i / 52) * 2.05,
      speed: 0.85 + Math.random() * 0.65,
      swirl: (modeRef.current === "enter" ? 1 : -1) * (1.7 + Math.random() * 1.2),
      selfSpin: (Math.random() > 0.5 ? 1 : -1) * (2.0 + Math.random() * 2.4),
      selfAngle: Math.random() * Math.PI * 2,
      baseSize: 26 + Math.random() * 16,
      spriteIdx: i % sprites.length,
    }));

    const isDarkPortal = document.documentElement.dataset.theme === "dark";
    const activeStreaks = isDarkPortal ? DARK_STREAK_COLORS : STREAK_COLORS;
    const streaks: WarpStreak[] = Array.from({ length: 20 }, (_, i) => ({
      angle: (i / 20) * Math.PI * 2 + Math.random() * 0.14,
      z: 0.28 + Math.random() * 1.85,
      speed: 1.95 + Math.random() * 1.15,
      len: 0.18 + Math.random() * 0.24,
      color: activeStreaks[i % activeStreaks.length],
      width: 1.8 + Math.random() * 2.0,
    }));

    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    const tick = (now: number) => {
      const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      const cx = w * 0.5;
      const cy = h * 0.5;
      const minDim = Math.min(w, h);

      const st = stagePhaseRef.current;
      const warpAccel =
        st === "jump"
          ? 2.85
          : st === "revealing"
            ? 2.5
            : 1.05 + Math.min(1.5, elapsed * 2.1);

      const holeR =
        st === "revealing"
          ? minDim * (0.31 + Math.min(0.45, Math.max(0, elapsed - 1.0) * 0.85))
          : st === "jump"
            ? minDim * 0.27
            : minDim * 0.23;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Radial pastel warp streaks outside clear center window
      for (let i = 0; i < streaks.length; i++) {
        const s = streaks[i];
        s.z -= dt * s.speed * warpAccel;
        if (s.z <= 0.16) {
          if (st === "revealing") continue;
          s.z = 2.0 + Math.random() * 0.35;
        }
        const nearProj = 1 / s.z;
        const farProj = 1 / (s.z + s.len * warpAccel);
        const r1 = holeR * 0.92 + 210 * nearProj;
        const r2 = holeR * 0.92 + 210 * farProj;
        const cos = Math.cos(s.angle);
        const sin = Math.sin(s.angle);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = Math.min(4.5, s.width * nearProj * 0.68);
        ctx.beginPath();
        ctx.moveTo(cx + cos * r2, cy + sin * r2);
        ctx.lineTo(cx + cos * r1, cy + sin * r1);
        ctx.stroke();
      }

      // 3D Swirling Floral Petals via direct matrix transform (no save/restore churn)
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.z -= dt * p.speed * warpAccel;
        if (p.z <= 0.16) {
          if (st === "revealing") continue;
          p.z = 2.1 + Math.random() * 0.35;
        }
        const invZ = 1 / p.z;
        p.angle += dt * p.swirl * (0.65 + invZ * 0.42);
        p.selfAngle += dt * p.selfSpin;

        const r = holeR * 0.8 + p.baseRadius * invZ;
        const px = cx + Math.cos(p.angle) * r;
        const py = cy + Math.sin(p.angle) * r;
        const size = p.baseSize * invZ;

        if (px < -size || px > w + size || py < -size || py > h + size) {
          continue;
        }

        const ringFade = Math.min(1, Math.max(0, (r - holeR * 0.8) / 48));
        const depthAlpha =
          p.z > 1.9
            ? Math.max(0, (2.35 - p.z) * 2)
            : p.z < 0.3
              ? Math.max(0, (p.z - 0.16) * 7)
              : 1;
        const alpha = ringFade * depthAlpha;
        if (alpha <= 0.02) continue;

        const cos = Math.cos(p.selfAngle);
        const sin = Math.sin(p.selfAngle);
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.setTransform(cos, sin, -sin, cos, px, py);
        const half = size * 0.5;
        ctx.drawImage(sprites[p.spriteIdx], -half, -half, size, size);
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [portalRunId]);

  if (phase === "idle") return null;

  const isRevealing = phase === "revealing";
  const isDarkPortal =
    typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";

  return (
    <div
      className={`fixed inset-0 z-[9999] overflow-hidden pointer-events-none transition-opacity duration-[850ms] ease-[cubic-bezier(0.4,0,0.2,1)] ${
        isRevealing ? "opacity-0" : "opacity-100"
      }`}
      aria-hidden="true"
    >
      {/* Pure GPU CSS hollow-center radial gradient ring (transparent center, themed outer edges) */}
      <div
        className={`absolute inset-0 transition-transform duration-[850ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isRevealing ? "scale-125" : "scale-100"
        }`}
        style={{
          background: isDarkPortal
            ? "radial-gradient(circle at center, rgba(8,10,14,0) 0%, rgba(8,10,14,0) 24%, rgba(20,24,33,0.68) 50%, rgba(12,15,20,0.88) 78%, rgba(6,8,12,0.96) 100%)"
            : "radial-gradient(circle at center, rgba(255,249,240,0) 0%, rgba(255,214,232,0) 24%, rgba(255,214,232,0.44) 48%, rgba(237,226,255,0.74) 76%, rgba(214,238,255,0.9) 100%)",
          willChange: "transform, opacity",
        }}
      />
      <canvas ref={canvasRef} className="relative block w-full h-full" />
    </div>
  );
}
