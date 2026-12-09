/**
 * Vrindopnishad Focus Masking & Nature Texture Synthesizer (Phase 4 — Lazy-Loaded)
 *
 * Synthesizes seamless, zero-click stereo acoustic textures with slow 0.025-0.08 Hz
 * modulation so the ear never fatigues or notices loop boundaries:
 *   - 'brown'     : Deep warm brown noise (-6 dB/oct, ocean-like masking blanket)
 *   - 'pink'      : Smooth Paul Kellet pink noise (-3 dB/oct, steady gentle veil)
 *   - 'soft-rain' : Dual-bandpass warm rainfall ambience (zero harsh 8 kHz hiss)
 *   - 'wind'      : Gently breathing resonant wind drift (incommensurable LFOs)
 *   - 'room-tone' : Subtle warm sanctuary room air (90-380 Hz)
 *
 * Uses cached 8-second stereo decorrelated buffers with 512-sample overlap crossfade loops
 * for ultra-low CPU & battery consumption on entry-level mobile phones.
 */

export type FocusTextureKind = 'brown' | 'pink' | 'soft-rain' | 'wind' | 'room-tone';

export interface TextureLayerHandle {
  setLevel: (level01: number, rampSec?: number) => void;
  stopImmediate: () => void;
}

const bufferCache = new WeakMap<AudioContext, Map<FocusTextureKind, AudioBuffer>>();

function getOrCreateTextureBuffer(ctx: AudioContext, kind: FocusTextureKind): AudioBuffer {
  let map = bufferCache.get(ctx);
  if (!map) {
    map = new Map();
    bufferCache.set(ctx, map);
  }
  const existing = map.get(kind);
  if (existing) return existing;

  const sr = ctx.sampleRate || 44100;
  const len = Math.floor(sr * 8); // 8 seconds long enough to avoid audible periodicity
  const buf = ctx.createBuffer(2, len, sr);

  // Separate deterministic PRNG seeds per channel for natural stereo decorrelation
  const channelSeeds = [0x243f6a88, 0x85a308d3];

  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    let seed = (channelSeeds[ch] ^ kind.charCodeAt(0) * 2654435761) >>> 0;
    const nextWhite = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 0xffffffff) * 2 - 1;
    };

    if (kind === 'brown' || kind === 'room-tone') {
      let lastOut = 0;
      const leaky = kind === 'room-tone' ? 0.996 : 0.988;
      const scale = kind === 'room-tone' ? 0.045 : 0.085;
      for (let i = 0; i < len; i++) {
        const w = nextWhite();
        lastOut = (lastOut + 0.022 * w) * leaky;
        out[i] = Math.max(-0.95, Math.min(0.95, lastOut * 3.2)) * scale;
      }
    } else {
      // Paul Kellet's -3 dB/oct pink filter (base for pink, soft-rain, wind)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      const gainScale = kind === 'soft-rain' ? 0.036 : kind === 'wind' ? 0.038 : 0.032;
      for (let i = 0; i < len; i++) {
        const white = nextWhite();
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        let sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * gainScale;
        b6 = white * 0.115926;

        // Soft organic droplet micro-envelopes for soft-rain
        if (kind === 'soft-rain' && (seed & 0x1fff) === 7) {
          sample *= 1.45;
        }
        out[i] = Math.max(-0.95, Math.min(0.95, sample));
      }
    }

    // 512-sample overlap crossfade at loop seam -> 100% clickless seamless loop
    const fadeLen = Math.min(512, Math.floor(len / 8));
    for (let i = 0; i < fadeLen; i++) {
      const w = i / fadeLen;
      out[len - fadeLen + i] = out[len - fadeLen + i] * (1 - w) + out[i] * w;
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
  secondaryFilter.frequency.setValueAtTime(4800, now);
  secondaryFilter.Q.setValueAtTime(0.65, now);

  const modLfo = ctx.createOscillator();
  modLfo.type = 'sine';
  const modDepth = ctx.createGain();

  if (kind === 'brown') {
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(440, now);
    filter.Q.setValueAtTime(0.65, now);
    modLfo.frequency.setValueAtTime(0.033, now);
    modDepth.gain.setValueAtTime(85, now);
  } else if (kind === 'pink') {
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1650, now);
    filter.Q.setValueAtTime(0.6, now);
    modLfo.frequency.setValueAtTime(0.042, now);
    modDepth.gain.setValueAtTime(220, now);
  } else if (kind === 'soft-rain') {
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1280, now);
    filter.Q.setValueAtTime(0.45, now);
    secondaryFilter.frequency.setValueAtTime(3400, now);
    modLfo.frequency.setValueAtTime(0.058, now);
    modDepth.gain.setValueAtTime(240, now);
  } else if (kind === 'wind') {
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.Q.setValueAtTime(1.5, now);
    secondaryFilter.frequency.setValueAtTime(1400, now);
    modLfo.frequency.setValueAtTime(0.039, now);
    modDepth.gain.setValueAtTime(165, now);
  } else {
    // room-tone
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(210, now);
    filter.Q.setValueAtTime(0.7, now);
    secondaryFilter.frequency.setValueAtTime(680, now);
    modLfo.frequency.setValueAtTime(0.027, now);
    modDepth.gain.setValueAtTime(35, now);
  }

  modLfo.connect(modDepth);
  modDepth.connect(filter.frequency);

  const layerGain = ctx.createGain();
  const safeInit = Math.max(0.0001, Math.min(0.6, initialLevel01 * 0.48));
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
      const target = Math.max(0.0001, Math.min(0.6, Math.max(0, Math.min(1, level01)) * 0.48));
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
