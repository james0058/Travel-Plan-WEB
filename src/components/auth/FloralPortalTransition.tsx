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
 * with a transparent center window surrounded by a pastel floral gradient ring.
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
  "rgba(255, 255, 255, 0.72)",
];

function createFlowerSprites(): HTMLCanvasElement[] {
  return FLOWER_COLORS.map((pal) => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");
    if (!ctx) return c;

    ctx.translate(32, 32);

    ctx.fillStyle = pal.petal;
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(0, -14, 7.6, 11.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = pal.inner;
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(0, -11, 4.2, 6.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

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

      // 1. Zoom current page into the center window smoothly
      const stage = getStage();
      if (stage) {
        stage.style.willChange = "transform, opacity";
        stage.style.transition =
          "transform 420ms cubic-bezier(0.55, 0.05, 0.85, 0.35), opacity 380ms ease-in";
        window.requestAnimationFrame(() => {
          stage.style.transform = "scale(1.15)";
          stage.style.opacity = "0.28";
        });
      }

      // 2. Swap route while keeping the center window open and bright
      const jumpTimer = window.setTimeout(async () => {
        stagePhaseRef.current = "jump";
        const sJump = getStage();
        if (sJump) {
          sJump.style.transition = "none";
          sJump.style.transform = "scale(0.84)";
          sJump.style.opacity = "0.18";
        }

        try {
          await detail.onNavigate?.();
        } finally {
          // 3. Zoom destination page smoothly forward into the clear center while outer floral gradient fades out
          const revealTimer = window.setTimeout(() => {
            stagePhaseRef.current = "revealing";
            setPhase("revealing");

            window.requestAnimationFrame(() => {
              const sReveal = getStage();
              if (sReveal) {
                sReveal.style.willChange = "transform, opacity";
                sReveal.style.transition =
                  "transform 540ms cubic-bezier(0.16, 1, 0.3, 1), opacity 440ms ease-out";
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
          }, 150);
          timersRef.current.push(revealTimer);
        }
      }, 420);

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

  // 60/120fps Canvas Floral Warp Tunnel with hollow center window + radial gradient ring
  useEffect(() => {
    if (phase === "idle") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const sprites = createFlowerSprites();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const particles: FlowerParticle[] = Array.from({ length: 88 }, (_, i) => ({
      angle: (i * 2.39996) % (Math.PI * 2),
      baseRadius: 72 + (i % 7) * 38 + Math.random() * 26,
      z: 0.25 + (i / 88) * 2.1,
      speed: 0.95 + Math.random() * 0.75,
      swirl: (mode === "enter" ? 1 : -1) * (1.8 + Math.random() * 1.4),
      selfSpin: (Math.random() > 0.5 ? 1 : -1) * (2.2 + Math.random() * 2.6),
      selfAngle: Math.random() * Math.PI * 2,
      baseSize: 22 + Math.random() * 16,
      spriteIdx: i % sprites.length,
    }));

    const streaks: WarpStreak[] = Array.from({ length: 30 }, (_, i) => ({
      angle: (i / 30) * Math.PI * 2 + Math.random() * 0.15,
      z: 0.25 + Math.random() * 1.9,
      speed: 2.2 + Math.random() * 1.4,
      len: 0.18 + Math.random() * 0.25,
      color: STREAK_COLORS[i % STREAK_COLORS.length],
      width: 1.6 + Math.random() * 2.2,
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
      const minDim = Math.min(w, h);
      const maxRadius = Math.hypot(cx, cy);

      const st = stagePhaseRef.current;
      const warpAccel =
        st === "jump"
          ? 3.1
          : st === "revealing"
            ? 2.7
            : 1.15 + Math.min(1.6, elapsed * 3.2);

      // Clear center window radius (stays transparent so center content is always visible)
      const holeR =
        st === "revealing"
          ? minDim * (0.3 + Math.min(0.45, Math.max(0, elapsed - 0.57) * 0.9))
          : st === "jump"
            ? minDim * 0.26
            : minDim * 0.22;

      ctx.clearRect(0, 0, w, h);

      // Hollow-center radial portal gradient (transparent center -> pastel floral ring edges)
      const tunnelGrad = ctx.createRadialGradient(
        cx,
        cy,
        Math.max(10, holeR * 0.72),
        cx,
        cy,
        Math.max(holeR + 40, maxRadius)
      );
      const wallOpacity = st === "revealing" ? 0.62 : 0.88;
      tunnelGrad.addColorStop(0, "rgba(255, 249, 240, 0)");
      tunnelGrad.addColorStop(0.24, "rgba(255, 214, 232, 0)");
      tunnelGrad.addColorStop(0.46, `rgba(255, 214, 232, ${(0.42 * wallOpacity).toFixed(2)})`);
      tunnelGrad.addColorStop(0.74, `rgba(237, 226, 255, ${(0.72 * wallOpacity).toFixed(2)})`);
      tunnelGrad.addColorStop(1, `rgba(214, 238, 255, ${(0.88 * wallOpacity).toFixed(2)})`);
      ctx.fillStyle = tunnelGrad;
      ctx.fillRect(0, 0, w, h);

      // Radial pastel warp streaks starting outside the clear center hole
      for (const s of streaks) {
        s.z -= dt * s.speed * warpAccel;
        if (s.z <= 0.14) {
          if (st === "revealing") continue;
          s.z = 2.0 + Math.random() * 0.4;
        }
        const nearProj = 1 / s.z;
        const farProj = 1 / (s.z + s.len * warpAccel);
        const r1 = holeR * 0.9 + 210 * nearProj;
        const r2 = holeR * 0.9 + 210 * farProj;
        const cos = Math.cos(s.angle);
        const sin = Math.sin(s.angle);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = Math.min(5, s.width * nearProj * 0.7);
        ctx.beginPath();
        ctx.moveTo(cx + cos * r2, cy + sin * r2);
        ctx.lineTo(cx + cos * r1, cy + sin * r1);
        ctx.stroke();
      }

      // 3D Swirling Floral Vortex Petals along the outer ring (center stays unobstructed)
      for (const p of particles) {
        p.z -= dt * p.speed * warpAccel;
        if (p.z <= 0.14) {
          if (st === "revealing") continue;
          p.z = 2.1 + Math.random() * 0.35;
        }
        const invZ = 1 / p.z;
        p.angle += dt * p.swirl * (0.65 + invZ * 0.45);
        p.selfAngle += dt * p.selfSpin;

        const r = holeR * 0.78 + p.baseRadius * invZ;
        const px = cx + Math.cos(p.angle) * r;
        const py = cy + Math.sin(p.angle) * r;
        const size = p.baseSize * invZ;

        if (px < -size || px > w + size || py < -size || py > h + size) {
          continue;
        }

        const ringFade = Math.min(1, Math.max(0, (r - holeR * 0.78) / 48));
        const depthAlpha =
          p.z > 1.9
            ? Math.max(0, (2.35 - p.z) * 2)
            : p.z < 0.28
              ? Math.max(0, (p.z - 0.14) * 7)
              : 1;
        const alpha = ringFade * depthAlpha;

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
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
}
