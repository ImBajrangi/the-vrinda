/**
 * Vrindopnishad Focus Masking & Nature Texture Synthesizer (Phase 4 — Lazy-Loaded)
 *
 * Synthesizes seamless, zero-click stereo acoustic textures with physical water-drop
 * physics and slow 0.025-0.08 Hz canopy modulation:
 *   - 'brown'     : Deep warm brown noise (-6 dB/oct, ocean-like masking blanket)
 *   - 'pink'      : Silk-filtered warm pink haze (lowpassed below 1.1 kHz, zero radio tinny fizz)
 *   - 'soft-rain' : 3-layer physical courtyard rainfall — (1) warm foliage/earth wash,
 *                   (2) independent stereo leaf/stone droplet patters, (3) subtle Minnaert
 *                   water-bubble upward chirps, plus a -6 dB @ 1.45 kHz AM-radio scoop.
 *   - 'wind'      : Gently breathing resonant breeze drift through trees
 *   - 'room-tone' : Subtle warm sanctuary room air (90-380 Hz)
 *
 * Cached 12-second stereo decorrelated buffers with 2048-sample equal-power crossfade loops
 * for ultra-low CPU & battery consumption on entry-level mobile phones.
 */

export type FocusTextureKind = 'brown' | 'pink' | 'soft-rain' | 'wind' | 'room-tone';

export interface TextureLayerHandle {
  setLevel: (level01: number, rampSec?: number) => void;
  stopImmediate: () => void;
}

const bufferCache = new WeakMap<AudioContext, Map<FocusTextureKind, AudioBuffer>>();

function makePrng(initialSeed: number): () => number {
  let seed = initialSeed >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
}

/**
 * Generates an independent stereo rain channel (canopy wash + leaf/stone droplet patters + Minnaert water plips).
 * Avoids constant stationary 1.3 kHz bandpass hiss (the classic "old radio static" artifact).
 */
function populatePhysicalRainChannel(out: Float32Array, sr: number, chSeed: number): void {
  const len = out.length;
  const rand = makePrng(chSeed);
  const nextWhite = () => rand() * 2 - 1;

  // Layer 1: Dark canopy foliage wash (68% deep brown earth rumble + 32% smoothed silk wash)
  // Using loop-harmonic sine modulation so there is zero cyclical jump at seam wrap.
  let brown = 0;
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  let silkLp = 0;
  const phase1 = rand() * Math.PI * 2;
  const phase2 = rand() * Math.PI * 2;

  for (let i = 0; i < len; i++) {
    const w = nextWhite();
    brown = (brown + 0.024 * w) * 0.990;

    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.022;
    b6 = w * 0.115926;

    // Smooth 1-pole veil on the pink shimmer so it feels silky rather than fizzy
    silkLp += 0.24 * (pink - silkLp);

    const frac = i / len;
    const gustSwell =
      0.86 +
      0.14 * Math.sin(2 * Math.PI * frac + phase1) +
      0.08 * Math.sin(4 * Math.PI * frac + phase2);

    out[i] = (brown * 0.145 + silkLp * 0.62) * gustSwell;
  }

  // Layer 2: Discrete Leaf & Courtyard Sandstone Patter Droplets (~22 drops/sec/channel)
  // Bandpassed transient noise micro-bursts (16-55 ms), varied cutoff & log-normal loudness.
  let cursor = Math.floor(sr * (0.02 + rand() * 0.06));
  while (cursor < len - 4096) {
    const dropDurSamples = Math.floor(sr * (0.016 + rand() * 0.042));
    const attackSamples = Math.max(16, Math.floor(sr * (0.0012 + rand() * 0.0028)));
    // Mostly soft background patters, with occasional medium/close courtyard drops
    const heavyRoll = rand();
    const dropAmp = heavyRoll > 0.88 ? 0.16 + rand() * 0.16 : 0.032 + rand() * 0.075;

    // Tune state-variable bandpass center per droplet (850 Hz wet wood/stone .. 4100 Hz bright leaf tip)
    const centerHz = 850 + Math.pow(rand(), 1.35) * 3250;
    const fCoeff = Math.min(0.82, 2 * Math.sin((Math.PI * centerHz) / sr));
    const qDamp = 0.28 + rand() * 0.34;
    let bp = 0;
    let lp = 0;

    const decayRate = 4.6 / Math.max(1, dropDurSamples);
    for (let k = 0; k < dropDurSamples && cursor + k < len; k++) {
      const env = k < attackSamples ? k / attackSamples : Math.exp(-(k - attackSamples) * decayRate);
      const exc = nextWhite();
      const hp = exc - lp - qDamp * bp;
      bp += fCoeff * hp;
      lp += fCoeff * bp;
      out[cursor + k] += bp * env * dropAmp;
    }

    // Subtle close-courtyard secondary splatter bounce on heavier drops
    if (heavyRoll > 0.84) {
      const bounceOffset = Math.floor(sr * (0.042 + rand() * 0.065));
      const bounceStart = cursor + bounceOffset;
      const bounceDur = Math.floor(dropDurSamples * 0.55);
      let bBp = 0;
      let bLp = 0;
      const bF = Math.min(0.86, 2 * Math.sin((Math.PI * Math.min(4800, centerHz * 1.25)) / sr));
      for (let k = 0; k < bounceDur && bounceStart + k < len; k++) {
        const env = Math.exp((-k * 4.8) / Math.max(1, bounceDur));
        const hp = nextWhite() - bLp - 0.38 * bBp;
        bBp += bF * hp;
        bLp += bF * bBp;
        out[bounceStart + k] += bBp * env * (dropAmp * 0.34);
      }
    }

    // Irregular Poisson-like spacing (average ~42 ms, varied 12-95 ms)
    cursor += Math.floor(sr * (0.012 + Math.pow(rand(), 1.2) * 0.088));
  }

  // Layer 3: Subtle Physics-Informed Minnaert Water-Bubble Plips (~5-7 liquid splashes/sec/channel)
  // Real bubbles trapped under a raindrop briefly ring upward in frequency as the cavity collapses.
  let bubbleCursor = Math.floor(sr * (0.07 + rand() * 0.14));
  while (bubbleCursor < len - 2400) {
    const durSamples = Math.floor(sr * (0.013 + rand() * 0.014));
    const f0 = 620 + Math.pow(rand(), 1.3) * 1280; // 620..1900 Hz natural drop range
    const chirpRatio = 1.32 + rand() * 0.32;
    const bAmp = 0.018 + Math.pow(rand(), 1.6) * 0.044;

    let phase = 0;
    for (let k = 0; k < durSamples && bubbleCursor + k < len; k++) {
      const progress = k / durSamples;
      // Smooth sine-squared onset fading smoothly over tail (zero click)
      const env = Math.sin(Math.PI * Math.min(1, progress * 1.15)) * Math.exp(-3.4 * progress);
      const instHz = f0 * Math.pow(chirpRatio, progress);
      phase += (2 * Math.PI * instHz) / sr;
      out[bubbleCursor + k] += Math.sin(phase) * env * bAmp;
    }

    bubbleCursor += Math.floor(sr * (0.075 + Math.pow(rand(), 1.15) * 0.24));
  }

  // Soft-knee saturation clip guard keeping headroom intact before equal-power loop overlap
  for (let i = 0; i < len; i++) {
    out[i] = Math.tanh(out[i] * 2.1) * 0.92;
  }
}

function getOrCreateTextureBuffer(ctx: AudioContext, kind: FocusTextureKind): AudioBuffer {
  let map = bufferCache.get(ctx);
  if (!map) {
    map = new Map();
    bufferCache.set(ctx, map);
  }
  const existing = map.get(kind);
  if (existing) return existing;

  const sr = ctx.sampleRate || 44100;
  const durSec = kind === 'soft-rain' || kind === 'wind' ? 12 : 8;
  const len = Math.floor(sr * durSec);
  const buf = ctx.createBuffer(2, len, sr);

  // Separate deterministic PRNG seeds per channel for natural stereo decorrelation
  const channelSeeds = [0x243f6a88, 0x85a308d3];

  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    const chSeed = (channelSeeds[ch] ^ kind.charCodeAt(0) * 2654435761) >>> 0;

    if (kind === 'soft-rain') {
      populatePhysicalRainChannel(out, sr, chSeed);
    } else if (kind === 'brown' || kind === 'room-tone') {
      const nextWhite = (() => {
        const r = makePrng(chSeed);
        return () => r() * 2 - 1;
      })();
      let lastOut = 0;
      const leaky = kind === 'room-tone' ? 0.996 : 0.988;
      const scale = kind === 'room-tone' ? 0.045 : 0.085;
      for (let i = 0; i < len; i++) {
        const w = nextWhite();
        lastOut = (lastOut + 0.022 * w) * leaky;
        out[i] = Math.max(-0.95, Math.min(0.95, lastOut * 3.2)) * scale;
      }
    } else {
      // Paul Kellet's -3 dB/oct pink filter smoothed with 1-pole silk veil for warm pink & wind
      const r = makePrng(chSeed);
      const nextWhite = () => r() * 2 - 1;
      const windPhase = r() * Math.PI * 2;
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      let veil = 0;
      const gainScale = kind === 'wind' ? 0.036 : 0.028;
      for (let i = 0; i < len; i++) {
        const white = nextWhite();
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * gainScale;
        b6 = white * 0.115926;

        veil += (kind === 'wind' ? 0.18 : 0.34) * (sample - veil);
        const breeze = kind === 'wind' ? 0.72 + 0.28 * Math.sin((2 * Math.PI * i) / len + windPhase) : 1;
        out[i] = Math.max(-0.95, Math.min(0.95, veil * breeze));
      }
    }

    // 2048-sample (~46 ms) equal-power overlap crossfade at loop seam -> 0.0 dB dip, zero click
    const fadeLen = Math.min(2048, Math.floor(len / 8));
    for (let i = 0; i < fadeLen; i++) {
      const angle = (i / fadeLen) * (Math.PI * 0.5);
      const tailW = Math.cos(angle);
      const headW = Math.sin(angle);
      out[len - fadeLen + i] = out[len - fadeLen + i] * tailW + out[i] * headW;
    }
  }

  map.set(kind, buf);
  return buf;
}

export function createFocusTextureLayer(
  ctx: AudioContext,
  dest: AudioNode,
  kind: FocusTextureKind,
  initialLevel01 = 0.25
): TextureLayerHandle {
  const now = ctx.currentTime;
  const buf = getOrCreateTextureBuffer(ctx, kind);

  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;

  const filter = ctx.createBiquadFilter();
  const secondaryFilter = ctx.createBiquadFilter();
  secondaryFilter.type = 'lowpass';
  secondaryFilter.frequency.setValueAtTime(4200, now);
  secondaryFilter.Q.setValueAtTime(0.6, now);

  const modLfo = ctx.createOscillator();
  modLfo.type = 'sine';
  const modDepth = ctx.createGain();

  if (kind === 'brown') {
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.Q.setValueAtTime(0.65, now);
    modLfo.frequency.setValueAtTime(0.033, now);
    modDepth.gain.setValueAtTime(75, now);
    modDepth.connect(filter.frequency);
  } else if (kind === 'pink') {
    // Soft low-passed warm haze (eliminates 2+ kHz AM-radio hiss completely)
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1020, now);
    filter.Q.setValueAtTime(0.55, now);
    secondaryFilter.frequency.setValueAtTime(2150, now);
    modLfo.frequency.setValueAtTime(0.042, now);
    modDepth.gain.setValueAtTime(140, now);
    modDepth.connect(filter.frequency);
  } else if (kind === 'soft-rain') {
    // Carve out the 1.2-2.2 kHz nasal AM-radio band; let warm foliage wash + 3-4.5 kHz droplets shine!
    filter.type = 'peaking';
    filter.frequency.setValueAtTime(1450, now);
    filter.Q.setValueAtTime(0.75, now);
    filter.gain.setValueAtTime(-6.0, now);
    secondaryFilter.frequency.setValueAtTime(4400, now);
    secondaryFilter.Q.setValueAtTime(0.55, now);
    modLfo.frequency.setValueAtTime(0.043, now);
    modDepth.gain.setValueAtTime(380, now);
    modDepth.connect(secondaryFilter.frequency);
  } else if (kind === 'wind') {
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340, now);
    filter.Q.setValueAtTime(1.35, now);
    secondaryFilter.frequency.setValueAtTime(1250, now);
    modLfo.frequency.setValueAtTime(0.039, now);
    modDepth.gain.setValueAtTime(135, now);
    modDepth.connect(filter.frequency);
  } else {
    // room-tone
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(200, now);
    filter.Q.setValueAtTime(0.7, now);
    secondaryFilter.frequency.setValueAtTime(640, now);
    modLfo.frequency.setValueAtTime(0.027, now);
    modDepth.gain.setValueAtTime(30, now);
    modDepth.connect(filter.frequency);
  }

  modLfo.connect(modDepth);

  const layerGain = ctx.createGain();
  const levelScale = kind === 'soft-rain' ? 0.92 : 0.48;
  const safeInit = Math.max(0.0001, Math.min(0.95, initialLevel01 * levelScale));
  layerGain.gain.setValueAtTime(0.0001, now);
  layerGain.gain.linearRampToValueAtTime(safeInit, now + 1.8);

  src.connect(filter);
  filter.connect(secondaryFilter);
  secondaryFilter.connect(layerGain);
  layerGain.connect(dest);

  src.start(now);
  modLfo.start(now);

  const nodes: AudioNode[] = [src, filter, secondaryFilter, modLfo, modDepth, layerGain];

  return {
    setLevel: (level01: number, rampSec = 0.08) => {
      const target = Math.max(0.0001, Math.min(0.95, Math.max(0, Math.min(1, level01)) * levelScale));
      const t = ctx.currentTime;
      try {
        layerGain.gain.setTargetAtTime(target, t, Math.max(0.02, rampSec / 3));
      } catch {
        layerGain.gain.value = target;
      }
    },
    stopImmediate: () => {
      try {
        src.stop();
      } catch {}
      try {
        modLfo.stop();
      } catch {}
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {}
      }
    },
  };
}
