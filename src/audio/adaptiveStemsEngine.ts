/**
 * Adaptive 5-Stem Contextual Soundscape Engine (Part A9 — EXPERIMENTAL, Opt-In)
 *
 * Dynamically balances 5 synchronized instrument layers (`drone`, `pad`, `ambience`,
 * `soft_melody`, `pulse`) over smooth 3.5-second equal-power ramps according to:
 *   - Reading vs. Listening vs. Sleep mode
 *   - Reading scroll pace (thins out immediately during rapid scrolling/skimming)
 *   - Session duration (subtly warms over calm long sessions)
 *   - Vrindavan Ashtayama prahar (traditional timing)
 *   - Scholar-reviewed ContentMoodVector (STRICTLY ignores unreviewed/draft vectors!)
 *   - Optional local-only biometric calm index (when user explicitly opts in)
 *
 * Lazy-loaded on demand so initial bundle pays 0 bytes.
 */

import { rampGainSmoothly, sharedAudioContext } from './sharedAudioContext';
import { VoiceLifecycleTracker } from './lookaheadScheduler';
import type { LayerMixerKey } from './layerMixer';
import type {
  AshtayamaPraharSlot,
  ContentMoodVector,
  ReferencePitchHz,
  SoundProfile,
  StemChannelName,
} from '../types/music';

export type StemGainMap = Record<StemChannelName, number>;

export interface AdaptiveStemContext {
  mode: 'reading' | 'listening' | 'sleep';
  soundProfile: SoundProfile;
  readingScrollPace: 'still' | 'steady' | 'fast';
  sessionMinutes: number;
  praharSlot?: AshtayamaPraharSlot;
  moodVector?: ContentMoodVector | null;
  /** Optional local-only biometric relaxation ratio 0 (elevated HR) .. 1 (settled). */
  biometricCalmRatio?: number | null;
}

/**
 * Pure deterministic 5-stem mix solver.
 * Guarantees:
 * - In Reading Mode: `pulse` is strictly 0.0; `soft_melody` drops to 0.0 during scrolling.
 * - Unreviewed/draft `moodVector` is strictly ignored (Part A9 & Part D).
 */
export function computeAdaptiveStemMix(ctx: AdaptiveStemContext): StemGainMap {
  const mix: StemGainMap = {
    drone: 0.72,
    pad: 0.22,
    ambience: 0.18,
    soft_melody: 0.0,
    pulse: 0.0,
  };

  // Strict scholar-review safeguard: never apply unreviewed AI mood vectors
  const reviewedVec = ctx.moodVector?.reviewStatus === 'scholar_reviewed' ? ctx.moodVector.vector : null;

  if (ctx.mode === 'sleep' || ctx.soundProfile === 'sleep') {
    mix.drone = 0.75;
    mix.pad = Math.max(0.08, 0.32 - Math.min(0.24, ctx.sessionMinutes * 0.008));
    mix.ambience = 0.22;
    mix.soft_melody = 0.0;
    mix.pulse = 0.0;
    return clampMix(mix);
  }

  if (ctx.mode === 'reading') {
    // Low surprise budget during reading: drone-centered, zero rhythmic pulse
    mix.pulse = 0.0;
    if (ctx.readingScrollPace === 'fast') {
      mix.drone = 0.78;
      mix.pad = 0.08;
      mix.ambience = 0.14;
      mix.soft_melody = 0.0;
    } else if (ctx.readingScrollPace === 'steady') {
      mix.drone = 0.75;
      mix.pad = Math.min(0.32, 0.16 + ctx.sessionMinutes * 0.015);
      mix.ambience = 0.2;
      mix.soft_melody = ctx.soundProfile === 'focus' ? 0.0 : 0.08;
    } else {
      mix.drone = 0.72;
      mix.pad = Math.min(0.38, 0.22 + ctx.sessionMinutes * 0.015);
      mix.ambience = 0.24;
      mix.soft_melody = ctx.soundProfile === 'focus' ? 0.0 : 0.14;
    }
    if (reviewedVec) {
      mix.pad = Math.min(0.42, mix.pad + reviewedVec.contemplation * 0.08);
      // Reading mode NEVER enables pulse even if scholar vector has high energy
      mix.pulse = 0.0;
    }
  } else {
    // Listening mode: richer devotional swell, still leaving voice clear
    mix.drone = 0.65;
    mix.pad = 0.34;
    mix.ambience = 0.22;
    mix.soft_melody = 0.14;
    mix.pulse = ctx.soundProfile === 'devotional_uplift' ? 0.35 : 0.0;

    if (reviewedVec) {
      mix.pad = Math.min(0.55, mix.pad + reviewedVec.devotion * 0.16);
      mix.soft_melody = Math.min(0.32, mix.soft_melody + reviewedVec.devotion * 0.12);
      if (ctx.soundProfile === 'devotional_uplift') {
        mix.pulse = Math.min(0.48, mix.pulse + reviewedVec.energy * 0.14);
      }
    }
  }

  // Traditional Ashtayama gentle color shift (zero health claims)
  if (ctx.praharSlot === 'mangala' || ctx.praharSlot === 'shayan') {
    mix.ambience = Math.min(0.32, mix.ambience + 0.05);
    mix.soft_melody = Math.max(0, mix.soft_melody - 0.04);
  }

  // Optional local-only biometric calming adaptation: when HR is elevated (calmRatio < 0.45), thin melodic density
  if (typeof ctx.biometricCalmRatio === 'number' && Number.isFinite(ctx.biometricCalmRatio)) {
    const calm = Math.max(0, Math.min(1, ctx.biometricCalmRatio));
    if (calm < 0.45) {
      mix.soft_melody *= 0.4;
      mix.pulse = 0.0;
      mix.drone = Math.min(0.85, mix.drone + 0.1);
    }
  }

  return clampMix(mix);
}

function clampMix(m: StemGainMap): StemGainMap {
  return {
    drone: Number(Math.max(0, Math.min(1, m.drone)).toFixed(3)),
    pad: Number(Math.max(0, Math.min(1, m.pad)).toFixed(3)),
    ambience: Number(Math.max(0, Math.min(1, m.ambience)).toFixed(3)),
    soft_melody: Number(Math.max(0, Math.min(1, m.soft_melody)).toFixed(3)),
    pulse: Number(Math.max(0, Math.min(1, m.pulse)).toFixed(3)),
  };
}

class AdaptiveStemsRuntime {
  private active = false;
  private startToken = 0;
  private currentMix: StemGainMap = { drone: 0.72, pad: 0.22, ambience: 0.18, soft_melody: 0, pulse: 0 };
  private stemGains: Partial<Record<StemChannelName, GainNode>> = {};
  private masterGain: GainNode | null = null;
  private oscs: OscillatorNode[] = [];
  private nodes: AudioNode[] = [];
  private tracker = new VoiceLifecycleTracker('adaptiveStems');
  private releaseActiveRig: (() => void) | null = null;

  public isActive(): boolean {
    return this.active;
  }

  public getCurrentMix(): StemGainMap {
    return { ...this.currentMix };
  }

  public async start(options: {
    baseSaHz: number;
    tuningHz?: ReferencePitchHz;
    context: AdaptiveStemContext;
    volume01?: number;
  }): Promise<boolean> {
    const token = ++this.startToken;
    this.stop();
    await sharedAudioContext.unlock();
    if (token !== this.startToken) return false;
    const ctx = sharedAudioContext.ensureContext();
    const bus = sharedAudioContext.getMusicBus();
    if (!ctx || !bus) return false;

    const now = ctx.currentTime;
    const sa = options.baseSaHz * ((options.tuningHz || 440) / 440);
    const mix = computeAdaptiveStemMix(options.context);
    this.currentMix = mix;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(Math.max(0.04, Math.min(0.45, (options.volume01 ?? 0.22) * 0.55)), now + 1.8);
    master.connect(bus);
    this.masterGain = master;
    this.nodes.push(master);

    const createStemChannel = (name: StemChannelName, freqs: number[], type: OscillatorType, cutoffHz: number) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(mix[name] * 0.25, now);
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(cutoffHz, now);
      lpf.connect(g);
      g.connect(master);
      this.stemGains[name] = g;
      this.nodes.push(g, lpf);

      for (const f of freqs) {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(f, now);
        osc.connect(lpf);
        osc.start(now);
        this.oscs.push(osc);
        this.nodes.push(osc);
      }
    };

    createStemChannel('drone', [sa, sa * 1.498, sa * 2], 'sine', 420);
    createStemChannel('pad', [sa * 1.25, sa * 1.5, sa * 2.003], 'triangle', 560);
    createStemChannel('ambience', [sa * 0.5, sa * 3.0], 'sine', 360);
    createStemChannel('soft_melody', [sa * 2.25], 'sine', 850);
    createStemChannel('pulse', [sa * 0.5], 'triangle', 220);

    this.releaseActiveRig = this.tracker.register({ sources: [...this.oscs], nodes: [...this.nodes] });
    this.active = true;
    return true;
  }

  public updateContext(context: AdaptiveStemContext, rampSec = 3.5): StemGainMap {
    const next = computeAdaptiveStemMix(context);
    this.currentMix = next;
    const ctx = sharedAudioContext.ensureContext();
    if (this.active && ctx) {
      const now = ctx.currentTime;
      for (const ch of ['drone', 'pad', 'ambience', 'soft_melody', 'pulse'] as StemChannelName[]) {
        const node = this.stemGains[ch];
        if (!node) continue;
        try {
          node.gain.cancelScheduledValues(now);
          node.gain.setValueAtTime(node.gain.value, now);
          node.gain.linearRampToValueAtTime(next[ch] * 0.25, now + Math.max(0.5, rampSec));
        } catch {}
      }
    }
    return next;
  }

  /** Direct live LayerMixer update via smooth exponential `setTargetAtTime` (tau = 25 ms). */
  public setLayerLevel(layer: LayerMixerKey, level01: number): void {
    const v = Math.max(0, Math.min(1, Number.isFinite(level01) ? level01 : 0));
    const ctx = sharedAudioContext.ensureContext();
    if (!this.active || !ctx) return;
    const now = ctx.currentTime;
    const apply = (ch: StemChannelName, mult: number) => {
      this.currentMix[ch] = Number((mult * v).toFixed(3));
      const g = this.stemGains[ch];
      if (!g) return;
      try {
        g.gain.setTargetAtTime(Math.max(0.0001, mult * v * 0.25), now, 0.025);
      } catch {
        g.gain.value = mult * v * 0.25;
      }
    };
    if (layer === 'bed') {
      apply('drone', 0.95);
      apply('pad', 0.65);
    } else if (layer === 'texture') {
      apply('ambience', 0.7);
    } else if (layer === 'melody') {
      apply('soft_melody', 0.65);
      apply('pulse', 0.35);
    }
  }

  public stop(options?: { immediate?: boolean }): void {
    this.startToken += 1;
    this.active = false;
    const oscsToStop = this.oscs;
    const nodesToDisconnect = this.nodes;
    const master = this.masterGain;
    const releaseRig = this.releaseActiveRig;
    this.oscs = [];
    this.nodes = [];
    this.stemGains = {};
    this.masterGain = null;
    this.releaseActiveRig = null;

    const disposeNow = () => {
      for (const o of oscsToStop) {
        try {
          o.stop();
        } catch {}
      }
      for (const n of nodesToDisconnect) {
        try {
          n.disconnect();
        } catch {}
      }
      releaseRig?.();
    };

    const ctx = sharedAudioContext.ensureContext();
    if (!options?.immediate && ctx && master && oscsToStop.length > 0) {
      rampGainSmoothly(master.gain, ctx, 0, 0.075, 'linear');
      const timer = setTimeout(disposeNow, 95);
      (timer as unknown as { unref?: () => void })?.unref?.();
    } else {
      disposeNow();
    }
  }
}

export const adaptiveStemsEngine = new AdaptiveStemsRuntime();
