"use client";

const SOUND_STORAGE_KEY = "puffytrip_map_sound_enabled";

let sharedAudioCtx: AudioContext | null = null;
let sharedNoiseBuffer: AudioBuffer | null = null;
let lastHoverSoundAt = 0;

export function isMapSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(SOUND_STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setMapSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // Ignore storage failures
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (sharedNoiseBuffer && sharedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return sharedNoiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.25);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  sharedNoiseBuffer = buffer;
  return buffer;
}

/**
 * Synthesizes a tactile "earth-shift / stone landmass slide" sound using Web Audio API.
 */
export function playEarthShiftSound(intensity: "hover" | "thud" = "hover"): void {
  if (!isMapSoundEnabled()) return;
  const nowMs = Date.now();
  if (intensity === "hover") {
    if (nowMs - lastHoverSoundAt < 85) return;
    lastHoverSoundAt = nowMs;
  }

  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") return;

  try {
    const t = ctx.currentTime;
    const isThud = intensity === "thud";
    const duration = isThud ? 0.2 : 0.11;

    // 1. Sub-bass tectonic shift oscillator
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(isThud ? 84 : 96, t);
    osc.frequency.exponentialRampToValueAtTime(isThud ? 34 : 46, t + duration);

    oscGain.gain.setValueAtTime(0.001, t);
    oscGain.gain.linearRampToValueAtTime(isThud ? 0.19 : 0.085, t + 0.015);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);

    // 2. Filtered granular rock/earth slide noise
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(isThud ? 210 : 250, t);
    filter.frequency.exponentialRampToValueAtTime(75, t + duration);
    filter.Q.value = 1.6;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, t);
    noiseGain.gain.linearRampToValueAtTime(isThud ? 0.14 : 0.06, t + 0.012);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(t);
    noise.stop(t + duration);
  } catch {
    // Ignore audio context restrictions
  }
}
