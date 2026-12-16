"use client";

let sharedAudioCtx: AudioContext | null = null;
let sharedNoiseBuffer: AudioBuffer | null = null;
let sharedWhiteNoiseBuffer: AudioBuffer | null = null;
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
  const length = Math.floor(ctx.sampleRate * 1.6);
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

function getWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (sharedWhiteNoiseBuffer && sharedWhiteNoiseBuffer.sampleRate === ctx.sampleRate) {
    return sharedWhiteNoiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 1.4);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  sharedWhiteNoiseBuffer = buffer;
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

function runWithAudioContext(fn: (ctx: AudioContext) => void, maxDelayMs = 260): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "running") {
    fn(ctx);
    return;
  }
  const requestedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
  ctx
    .resume()
    .then(() => {
      const elapsed =
        (typeof performance !== "undefined" ? performance.now() : Date.now()) - requestedAt;
      if (ctx.state === "running" && elapsed <= maxDelayMs) {
        fn(ctx);
      }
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
  }, 500);
}

/**
 * Plays a swirling floral vortex portal whoosh + pastel chime for login/logout transitions.
 */
export function playFloralPortalSound(mode: "enter" | "exit"): void {
  runWithAudioContext((ctx) => {
    try {
      const t = ctx.currentTime;
      const isDark = isDarkThemeActive();

      if (isDark) {
        // 1. High-voltage lightning crackle (white noise bursts)
        const crackNoise = ctx.createBufferSource();
        crackNoise.buffer = getWhiteNoiseBuffer(ctx);
        const crackBand = ctx.createBiquadFilter();
        crackBand.type = "bandpass";
        crackBand.Q.value = 1.6;
        crackBand.frequency.setValueAtTime(mode === "enter" ? 2400 : 1900, t);
        crackBand.frequency.exponentialRampToValueAtTime(680, t + 0.16);
        const crackGain = ctx.createGain();
        crackGain.gain.setValueAtTime(0.001, t);
        crackGain.gain.linearRampToValueAtTime(0.28, t + 0.008);
        crackGain.gain.exponentialRampToValueAtTime(0.03, t + 0.038);
        crackGain.gain.linearRampToValueAtTime(0.22, t + 0.048);
        crackGain.gain.exponentialRampToValueAtTime(0.02, t + 0.082);
        crackGain.gain.linearRampToValueAtTime(0.16, t + 0.095);
        crackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        crackNoise.connect(crackBand);
        crackBand.connect(crackGain);
        crackGain.connect(ctx.destination);
        crackNoise.start(t);
        crackNoise.stop(t + 0.22);

        // 2. Thunderclap sub-bass impact
        const subOsc = ctx.createOscillator();
        const subGain = ctx.createGain();
        subOsc.type = "sine";
        subOsc.frequency.setValueAtTime(mode === "enter" ? 96 : 82, t + 0.03);
        subOsc.frequency.exponentialRampToValueAtTime(26, t + 0.58);
        subGain.gain.setValueAtTime(0.001, t + 0.03);
        subGain.gain.linearRampToValueAtTime(0.32, t + 0.065);
        subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
        subOsc.connect(subGain);
        subGain.connect(ctx.destination);
        subOsc.start(t + 0.03);
        subOsc.stop(t + 0.62);

        // 3. Rolling thunder rumble tail with LFO modulation
        const rumble = ctx.createBufferSource();
        rumble.buffer = getNoiseBuffer(ctx);
        const lowpass = ctx.createBiquadFilter();
        lowpass.type = "lowpass";
        lowpass.frequency.setValueAtTime(340, t + 0.08);
        lowpass.frequency.exponentialRampToValueAtTime(80, t + 1.42);
        const rumbleGain = ctx.createGain();
        rumbleGain.gain.setValueAtTime(0.001, t + 0.06);
        rumbleGain.gain.linearRampToValueAtTime(0.24, t + 0.18);
        rumbleGain.gain.linearRampToValueAtTime(0.14, t + 0.72);
        rumbleGain.gain.exponentialRampToValueAtTime(0.001, t + 1.44);

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = "sine";
        lfo.frequency.setValueAtTime(6.5, t + 0.1);
        lfoGain.gain.setValueAtTime(0.06, t + 0.1);
        lfo.connect(lfoGain);
        lfoGain.connect(rumbleGain.gain);

        rumble.connect(lowpass);
        lowpass.connect(rumbleGain);
        rumbleGain.connect(ctx.destination);
        rumble.start(t + 0.06);
        lfo.start(t + 0.06);
        rumble.stop(t + 1.46);
        lfo.stop(t + 1.46);
        return;
      }

      // 1. Swirling flower-wind whoosh (bandpass noise sweep)
      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.Q.value = 2.6;
      if (mode === "enter") {
        band.frequency.setValueAtTime(260, t);
        band.frequency.exponentialRampToValueAtTime(1650, t + 0.72);
        band.frequency.exponentialRampToValueAtTime(480, t + 1.42);
      } else {
        band.frequency.setValueAtTime(1250, t);
        band.frequency.exponentialRampToValueAtTime(320, t + 1.38);
      }
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.001, t);
      noiseGain.gain.linearRampToValueAtTime(0.13, t + 0.24);
      noiseGain.gain.linearRampToValueAtTime(0.15, t + 0.78);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 1.42);
      noise.connect(band);
      band.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(t);
      noise.stop(t + 1.46);

      // 2. Magical warp arpeggio peaking as destination settles & zooms in
      const notes =
        mode === "enter"
          ? [523.25, 659.25, 783.99, 1046.5, 1318.5] // C5 E5 G5 C6 E6
          : [1046.5, 987.77, 783.99, 659.25, 523.25]; // C6 B5 G5 E5 C5

      notes.forEach((freq, idx) => {
        const start = t + 0.16 + idx * 0.165;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.075, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.48);
      });
    } catch {
      // Ignore audio errors
    }
  }, 500);
}

let lastUiSoundAt = 0;

/**
 * Plays a cute wooden latch pop + soft pastel sparkle chime when pressing buttons/functions.
 */
export function playUiPressSound(): void {
  const nowMs = Date.now();
  if (nowMs - lastUiSoundAt < 55) return;
  lastUiSoundAt = nowMs;

  runWithAudioContext((ctx) => {
    try {
      const t = ctx.currentTime;

      // 1. Soft wooden latch tap (or deep mechanical click in Obsidian Dark)
      const isDark = isDarkThemeActive();
      const tapOsc = ctx.createOscillator();
      const tapGain = ctx.createGain();
      tapOsc.type = "triangle";
      tapOsc.frequency.setValueAtTime(isDark ? 190 : 320, t);
      tapOsc.frequency.exponentialRampToValueAtTime(isDark ? 95 : 135, t + 0.045);
      tapGain.gain.setValueAtTime(isDark ? 0.14 : 0.11, t);
      tapGain.gain.exponentialRampToValueAtTime(0.001, t + (isDark ? 0.055 : 0.05));
      tapOsc.connect(tapGain);
      tapGain.connect(ctx.destination);
      tapOsc.start(t);
      tapOsc.stop(t + 0.055);
      if (isDark) return;

      // 2. Cute pastel sparkle note
      const bellOsc = ctx.createOscillator();
      const bellGain = ctx.createGain();
      bellOsc.type = "sine";
      bellOsc.frequency.setValueAtTime(784, t + 0.02);
      bellOsc.frequency.exponentialRampToValueAtTime(1046.5, t + 0.13);
      bellGain.gain.setValueAtTime(0.001, t + 0.02);
      bellGain.gain.linearRampToValueAtTime(0.065, t + 0.045);
      bellGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      bellOsc.connect(bellGain);
      bellGain.connect(ctx.destination);
      bellOsc.start(t + 0.02);
      bellOsc.stop(t + 0.17);
    } catch {
      // Ignore audio errors
    }
  }, 500);
}

/**
 * Plays a crisp cute wooden double-clack ("แต๊กๆ") for dropdown buttons and options.
 */
export function playDropdownTapSound(kind: "open" | "pick" = "open"): void {
  const nowMs = Date.now();
  if (nowMs - lastUiSoundAt < 55) return;
  lastUiSoundAt = nowMs;

  runWithAudioContext((ctx) => {
    try {
      const t = ctx.currentTime;
      const clicks = kind === "open" ? [740, 960] : [640, 1080];

      clicks.forEach((startFreq, idx) => {
        const start = t + idx * 0.052;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = "triangle";
        osc.frequency.setValueAtTime(startFreq, start);
        osc.frequency.exponentialRampToValueAtTime(startFreq * 0.38, start + 0.032);

        filter.type = "bandpass";
        filter.frequency.setValueAtTime(1150, start);
        filter.Q.value = 2.1;

        gain.gain.setValueAtTime(0.15, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.038);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.042);
      });
    } catch {
      // Ignore audio errors
    }
  }, 500);
}

/**
 * Plays a distinct bubbly tick/check sound ("ติ๊ง-ปิ๊ง!" when checking ON, soft pop when OFF).
 */
export function playTickCheckSound(checked = true): void {
  const nowMs = Date.now();
  if (nowMs - lastUiSoundAt < 55) return;
  lastUiSoundAt = nowMs;

  runWithAudioContext((ctx) => {
    try {
      const t = ctx.currentTime;
      if (checked) {
        const notes = [
          { freq: 659.25, offset: 0, dur: 0.07, peak: 0.08 },
          { freq: 1174.66, offset: 0.052, dur: 0.14, peak: 0.095 },
        ];
        notes.forEach((n) => {
          const start = t + n.offset;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(n.freq, start);
          if (n.offset > 0) {
            osc.frequency.exponentialRampToValueAtTime(1567.98, start + 0.09);
          }
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.linearRampToValueAtTime(n.peak, start + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, start + n.dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + n.dur + 0.01);
        });
      } else {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, t);
        osc.frequency.exponentialRampToValueAtTime(360, t + 0.085);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.085, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.11);
      }
    } catch {
      // Ignore audio errors
    }
  }, 500);
}

/**
 * Plays a cute fluttering double-beat heart chime when liking/unliking a place.
 */
export function playHeartVoteSound(liked = true): void {
  const nowMs = Date.now();
  if (nowMs - lastUiSoundAt < 55) return;
  lastUiSoundAt = nowMs;

  runWithAudioContext((ctx) => {
    try {
      const t = ctx.currentTime;
      if (liked) {
        // Soft warm heart thump
        const beat = ctx.createOscillator();
        const beatGain = ctx.createGain();
        beat.type = "sine";
        beat.frequency.setValueAtTime(210, t);
        beat.frequency.exponentialRampToValueAtTime(115, t + 0.065);
        beatGain.gain.setValueAtTime(0.001, t);
        beatGain.gain.linearRampToValueAtTime(0.11, t + 0.015);
        beatGain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
        beat.connect(beatGain);
        beatGain.connect(ctx.destination);
        beat.start(t);
        beat.stop(t + 0.08);

        // Sweet ascending double heart chime
        const chimes = [
          { f1: 880, f2: 1046.5, offset: 0.018, dur: 0.11, peak: 0.07 },
          { f1: 1174.66, f2: 1567.98, offset: 0.072, dur: 0.17, peak: 0.085 },
        ];
        chimes.forEach((c) => {
          const start = t + c.offset;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(c.f1, start);
          osc.frequency.exponentialRampToValueAtTime(c.f2, start + c.dur * 0.65);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.linearRampToValueAtTime(c.peak, start + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.001, start + c.dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + c.dur + 0.01);
        });
      } else {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(523.25, t);
        osc.frequency.exponentialRampToValueAtTime(320, t + 0.085);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.075, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.11);
      }
    } catch {
      // Ignore audio errors
    }
  }, 500);
}

/**
 * Plays a gentle wooden close/dismiss sound for Cancel ("ยกเลิก") buttons matching the cartoon button style.
 */
export function playCancelBackSound(): void {
  const nowMs = Date.now();
  if (nowMs - lastUiSoundAt < 55) return;
  lastUiSoundAt = nowMs;

  runWithAudioContext((ctx) => {
    try {
      const t = ctx.currentTime;

      const tap = ctx.createOscillator();
      const tapGain = ctx.createGain();
      tap.type = "triangle";
      tap.frequency.setValueAtTime(280, t);
      tap.frequency.exponentialRampToValueAtTime(130, t + 0.05);
      tapGain.gain.setValueAtTime(0.11, t);
      tapGain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      tap.connect(tapGain);
      tapGain.connect(ctx.destination);
      tap.start(t);
      tap.stop(t + 0.065);

      const close = ctx.createOscillator();
      const closeGain = ctx.createGain();
      close.type = "sine";
      close.frequency.setValueAtTime(523.25, t + 0.02);
      close.frequency.exponentialRampToValueAtTime(392, t + 0.12);
      closeGain.gain.setValueAtTime(0.001, t + 0.02);
      closeGain.gain.linearRampToValueAtTime(0.065, t + 0.04);
      closeGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      close.connect(closeGain);
      closeGain.connect(ctx.destination);
      close.start(t + 0.02);
      close.stop(t + 0.15);
    } catch {
      // Ignore audio errors
    }
  }, 500);
}

/**
 * Plays a cheerful rising pop-chime for Add / Plus ("+" / "เพิ่ม...") buttons.
 */
export function playAddPlusSound(): void {
  const nowMs = Date.now();
  if (nowMs - lastUiSoundAt < 55) return;
  lastUiSoundAt = nowMs;

  runWithAudioContext((ctx) => {
    try {
      const t = ctx.currentTime;

      const pop = ctx.createOscillator();
      const popGain = ctx.createGain();
      pop.type = "triangle";
      pop.frequency.setValueAtTime(380, t);
      pop.frequency.exponentialRampToValueAtTime(640, t + 0.045);
      popGain.gain.setValueAtTime(0.11, t);
      popGain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      pop.connect(popGain);
      popGain.connect(ctx.destination);
      pop.start(t);
      pop.stop(t + 0.06);

      const notes = [880, 1318.51];
      notes.forEach((freq, idx) => {
        const start = t + 0.02 + idx * 0.045;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.07, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.13);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.14);
      });
    } catch {
      // Ignore audio errors
    }
  }, 500);
}

function isDarkThemeActive(): boolean {
  return typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";
}

/**
 * Weighted mechanical lock click when switching to Obsidian Dark,
 * or bright pastel chime when switching back to Pastel Light.
 */
export function playThemeSwitchSound(toDark: boolean): void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (toDark) {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(75, t + 0.09);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.12);
    } else {
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(780, t + 0.11);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.15);
    }
  } catch {
    // Ignore audio errors
  }
}

export function isDarkSoundMode(): boolean {
  return isDarkThemeActive();
}
