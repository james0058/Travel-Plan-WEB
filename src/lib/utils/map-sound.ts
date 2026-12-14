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
  const length = Math.floor(ctx.sampleRate * 1.1);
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

let lastDoorSoundAt = 0;

function runWithAudioContext(fn: (ctx: AudioContext) => void): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "running") {
    fn(ctx);
    return;
  }
  ctx
    .resume()
    .then(() => {
      if (ctx.state === "running") fn(ctx);
    })
    .catch(() => {});
}

/**
 * Plays a cute wooden door creak + soft chime when hovering or touching the brown logout door.
 */
export function playDoorOpenSound(): void {
  const nowMs = Date.now();
  if (nowMs - lastDoorSoundAt < 260) return;
  lastDoorSoundAt = nowMs;

  runWithAudioContext((ctx) => {
    try {
      const t = ctx.currentTime;

      // 1. Soft wooden latch click
      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();
      clickOsc.type = "triangle";
      clickOsc.frequency.setValueAtTime(220, t);
      clickOsc.frequency.exponentialRampToValueAtTime(95, t + 0.045);
      clickGain.gain.setValueAtTime(0.14, t);
      clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      clickOsc.connect(clickGain);
      clickGain.connect(ctx.destination);
      clickOsc.start(t);
      clickOsc.stop(t + 0.055);

      // 2. Cute gentle wooden door creak glide
      const creakOsc = ctx.createOscillator();
      const creakFilter = ctx.createBiquadFilter();
      const creakGain = ctx.createGain();
      creakOsc.type = "sawtooth";
      creakOsc.frequency.setValueAtTime(260, t + 0.04);
      creakOsc.frequency.exponentialRampToValueAtTime(410, t + 0.14);
      creakOsc.frequency.exponentialRampToValueAtTime(320, t + 0.23);

      creakFilter.type = "bandpass";
      creakFilter.frequency.setValueAtTime(680, t + 0.04);
      creakFilter.Q.value = 3.2;

      creakGain.gain.setValueAtTime(0.001, t + 0.03);
      creakGain.gain.linearRampToValueAtTime(0.08, t + 0.08);
      creakGain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

      creakOsc.connect(creakFilter);
      creakFilter.connect(creakGain);
      creakGain.connect(ctx.destination);
      creakOsc.start(t + 0.03);
      creakOsc.stop(t + 0.26);

      // 3. Tiny warm pastel sparkle note
      const bellOsc = ctx.createOscillator();
      const bellGain = ctx.createGain();
      bellOsc.type = "sine";
      bellOsc.frequency.setValueAtTime(784, t + 0.08);
      bellOsc.frequency.exponentialRampToValueAtTime(1046.5, t + 0.22);
      bellGain.gain.setValueAtTime(0.001, t + 0.08);
      bellGain.gain.linearRampToValueAtTime(0.06, t + 0.11);
      bellGain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      bellOsc.connect(bellGain);
      bellGain.connect(ctx.destination);
      bellOsc.start(t + 0.08);
      bellOsc.stop(t + 0.29);
    } catch {
      // Ignore audio errors
    }
  });
}

/**
 * Plays a swirling floral vortex portal whoosh + pastel chime for login/logout transitions.
 */
export function playFloralPortalSound(mode: "enter" | "exit"): void {
  runWithAudioContext((ctx) => {
    try {
      const t = ctx.currentTime;

      // 1. Swirling flower-wind whoosh (bandpass noise sweep)
      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.Q.value = 2.6;
      if (mode === "enter") {
        band.frequency.setValueAtTime(280, t);
        band.frequency.exponentialRampToValueAtTime(1750, t + 0.44);
        band.frequency.exponentialRampToValueAtTime(520, t + 0.92);
      } else {
        band.frequency.setValueAtTime(1250, t);
        band.frequency.exponentialRampToValueAtTime(340, t + 0.85);
      }
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.001, t);
      noiseGain.gain.linearRampToValueAtTime(0.14, t + 0.18);
      noiseGain.gain.linearRampToValueAtTime(0.16, t + 0.45);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.92);
      noise.connect(band);
      band.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(t);
      noise.stop(t + 0.95);

      // 2. Magical warp arpeggio peaking right as destination zooms in (~450ms)
      const notes =
        mode === "enter"
          ? [523.25, 659.25, 783.99, 1046.5, 1318.5] // C5 E5 G5 C6 E6
          : [1046.5, 987.77, 783.99, 659.25, 523.25]; // C6 B5 G5 E5 C5

      notes.forEach((freq, idx) => {
        const start = t + 0.1 + idx * 0.105;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.08, start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.42);
      });
    } catch {
      // Ignore audio errors
    }
  });
}
