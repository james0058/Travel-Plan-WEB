"use client";

let sharedAudioCtx: AudioContext | null = null;
let sharedNoiseBuffer: AudioBuffer | null = null;
let lastHoverSoundAt = 0;
let unlockRegistered = false;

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
  if (!unlockRegistered) {
    unlockRegistered = true;
    const unlock = () => {
      if (sharedAudioCtx && sharedAudioCtx.state === "suspended") {
        sharedAudioCtx.resume().catch(() => {});
      }
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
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
  const length = Math.floor(ctx.sampleRate * 0.7);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Brown-ish smoothed noise for deep geological rumble texture
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.08 * white) / 1.08;
    data[i] = Math.max(-1, Math.min(1, last * 3.4));
  }
  sharedNoiseBuffer = buffer;
  return buffer;
}

/**
 * Synthesizes a long, deep bass earthquake / tectonic earth-shift rumble (always enabled).
 */
export function playEarthShiftSound(intensity: "hover" | "thud" = "hover"): void {
  const nowMs = Date.now();
  if (intensity === "hover") {
    if (nowMs - lastHoverSoundAt < 130) return;
    lastHoverSoundAt = nowMs;
  }

  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") return;

  try {
    const t = ctx.currentTime;
    const isThud = intensity === "thud";
    const duration = isThud ? 0.56 : 0.34;

    // 1. Primary deep seismic sub-bass wave
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = "sine";
    subOsc.frequency.setValueAtTime(isThud ? 48 : 56, t);
    subOsc.frequency.exponentialRampToValueAtTime(isThud ? 19 : 24, t + duration);

    subGain.gain.setValueAtTime(0.001, t);
    subGain.gain.linearRampToValueAtTime(isThud ? 0.28 : 0.14, t + 0.035);
    subGain.gain.setValueAtTime(isThud ? 0.22 : 0.1, t + duration * 0.45);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    // 2. Low-frequency tremor LFO modulating rumble texture
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(isThud ? 13 : 16, t);
    lfoGain.gain.setValueAtTime(isThud ? 0.09 : 0.045, t);
    lfo.connect(lfoGain);
    lfoGain.connect(subGain.gain);

    subOsc.connect(subGain);
    subGain.connect(ctx.destination);
    subOsc.start(t);
    lfo.start(t);
    subOsc.stop(t + duration + 0.03);
    lfo.stop(t + duration + 0.03);

    // 3. Second deep tectonic body harmonic
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = "triangle";
    bodyOsc.frequency.setValueAtTime(isThud ? 34 : 42, t);
    bodyOsc.frequency.exponentialRampToValueAtTime(15, t + duration);

    bodyGain.gain.setValueAtTime(0.001, t);
    bodyGain.gain.linearRampToValueAtTime(isThud ? 0.16 : 0.075, t + 0.04);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    bodyOsc.start(t);
    bodyOsc.stop(t + duration + 0.03);

    // 4. Deep filtered earth-grinding / geological rumble noise
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.setValueAtTime(isThud ? 145 : 130, t);
    lowpass.frequency.exponentialRampToValueAtTime(36, t + duration);
    lowpass.Q.value = 2.4;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, t);
    noiseGain.gain.linearRampToValueAtTime(isThud ? 0.24 : 0.11, t + 0.03);
    noiseGain.gain.setValueAtTime(isThud ? 0.18 : 0.08, t + duration * 0.5);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    noise.connect(lowpass);
    lowpass.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(t);
    noise.stop(t + duration + 0.02);
  } catch {
    // Ignore audio context restrictions
  }
}
