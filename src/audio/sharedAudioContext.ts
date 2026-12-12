/**
 * SharedAudioContextManager — Single Platform-Wide Web Audio Graph Owner
 *
 * Unifies all platform audio subsystems (Music Engine, NaadAcoustics Tanpura/Voice,
 * SacredChimeEngine, and DhyanaFocusModal) onto ONE AudioContext so mobile/iOS Safari
 * never exhausts hardware contexts or leaks overlapping audio across SPA routes.
 *
 * Bus topology:
 *   musicInput   -> musicMasterGain -> masterLimiter -> ctx.destination
 *   narrationBus -> narrationGain   -> masterLimiter -> ctx.destination
 *   effectsBus   -> effectsGain     -> masterLimiter -> ctx.destination
 */

export type AudioContextLifecycleState = 'unavailable' | 'suspended' | 'running' | 'interrupted' | 'closed';

type InterruptionListener = (state: AudioContextLifecycleState) => void;

/**
 * Pure Safari / Apple WebKit detector (true for macOS Safari, iOS Safari, and iOS WKWebView;
 * false for Chrome, Edge, Opera, Firefox desktop, and Android browsers).
 */
export function detectSafariWebKit(
  ua: string,
  platform = '',
  maxTouchPoints = 0
): boolean {
  if (!ua) return false;
  if (/Chrome|CriOS|Chromium|Edg|EdgiOS|OPR|OPiOS|Firefox|Android/i.test(ua)) {
    return false;
  }
  const isAppleTouch = /iPhone|iPad|iPod/i.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1);
  if (isAppleTouch && /AppleWebKit|Safari/i.test(ua)) return true;
  return /Safari/i.test(ua) && /AppleWebKit/i.test(ua);
}

export function isSafariWebKit(): boolean {
  if (typeof navigator === 'undefined') return false;
  return detectSafariWebKit(
    navigator.userAgent || '',
    navigator.platform || '',
    navigator.maxTouchPoints || 0
  );
}

class SharedAudioContextManager {
  private ctx: AudioContext | null = null;
  private dcBlockFilter: BiquadFilterNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private musicBus: GainNode | null = null;
  private musicAnalyser: AnalyserNode | null = null;
  private analyserTimeData: Uint8Array<ArrayBuffer> | null = null;
  private speechCarveFilter: BiquadFilterNode | null = null;
  private narrationBus: GainNode | null = null;
  private effectsBus: GainNode | null = null;
  private attachedNarrationElements = new WeakSet<HTMLMediaElement>();
  private isUnlocked = false;
  private gestureUnlockBound = false;
  private pendingResumePromise: Promise<void> | null = null;
  private listeners = new Set<InterruptionListener>();

  public isWebAudioSupported(): boolean {
    if (typeof window === 'undefined') return false;
    return Boolean(
      window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    );
  }

  public getState(): AudioContextLifecycleState {
    if (!this.ctx) return this.isWebAudioSupported() ? 'suspended' : 'unavailable';
    const raw = this.ctx.state as string;
    if (raw === 'interrupted') return 'interrupted';
    if (raw === 'running' || raw === 'suspended' || raw === 'closed') return raw;
    return 'suspended';
  }

  public subscribeState(listener: InterruptionListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitState(): void {
    const state = this.getState();
    this.listeners.forEach((fn) => {
      try {
        fn(state);
      } catch {}
    });
  }

  /**
   * Lazily initializes the single shared AudioContext and master bus graph.
   * Must be invoked on demand (ideally inside a user gesture to satisfy autoplay rules).
   */
  public ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx && this.ctx.state !== 'closed') {
      return this.ctx;
    }

    const AudioCtxClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxClass) return null;

    try {
      // Request 'playback' latencyHint so Android AAudio/OpenSL ES & iOS CoreAudio allocate a
      // smooth continuous-playback render buffer (~40-100ms) instead of tiny 3-5ms interactive
      // buffers that underrun/crackle during mobile touch scrolling and UI transitions.
      let ctx: AudioContext;
      try {
        ctx = new AudioCtxClass({ latencyHint: 'playback' });
      } catch {
        ctx = new AudioCtxClass();
      }
      this.ctx = ctx;

      // Master 20 Hz DC-offset & subsonic blocking HPF before limiter (protects speakers & eliminates DC clicks)
      const dcBlock = ctx.createBiquadFilter();
      dcBlock.type = 'highpass';
      dcBlock.frequency.setValueAtTime(20, ctx.currentTime);
      dcBlock.Q.setValueAtTime(0.707, ctx.currentTime);

      // Gentle master soft limiter prevents clipping when Narration + Music + Chime overlap
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.setValueAtTime(-2.5, ctx.currentTime);
      limiter.knee.setValueAtTime(6, ctx.currentTime);
      limiter.ratio.setValueAtTime(10, ctx.currentTime);
      limiter.attack.setValueAtTime(0.004, ctx.currentTime);
      limiter.release.setValueAtTime(0.14, ctx.currentTime);
      dcBlock.connect(limiter);
      limiter.connect(ctx.destination);
      this.dcBlockFilter = dcBlock;
      this.masterLimiter = limiter;

      const musicBus = ctx.createGain();
      musicBus.gain.setValueAtTime(1, ctx.currentTime);

      // Part A2: Permanent 80 Hz High-Pass Filter rolls off sub-bass mud on phone speakers
      const musicHpf = ctx.createBiquadFilter();
      musicHpf.type = 'highpass';
      musicHpf.frequency.setValueAtTime(80, ctx.currentTime);
      musicHpf.Q.setValueAtTime(0.707, ctx.currentTime);

      // Part A2: Dynamic 1–4 kHz speech-intelligibility pocket carving (ANSI S3.5 SII)
      // Flat (0 dB) during reading; dips -4 dB (-6 dB Clear Voice) during narration
      const speechCarve = ctx.createBiquadFilter();
      speechCarve.type = 'peaking';
      speechCarve.frequency.setValueAtTime(2400, ctx.currentTime);
      speechCarve.Q.setValueAtTime(0.85, ctx.currentTime);
      if (speechCarve.gain) {
        speechCarve.gain.setValueAtTime(0, ctx.currentTime);
      }

      musicBus.connect(musicHpf);
      musicHpf.connect(speechCarve);
      speechCarve.connect(dcBlock);
      this.musicBus = musicBus;
      this.speechCarveFilter = speechCarve;

      // Side-tap AnalyserNode (fftSize = 256 <= 512, NEVER in main signal path)
      if (typeof ctx.createAnalyser === 'function') {
        try {
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.85;
          musicBus.connect(analyser);
          this.musicAnalyser = analyser;
          this.analyserTimeData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        } catch {
          this.musicAnalyser = null;
        }
      }

      const narrationBus = ctx.createGain();
      narrationBus.gain.setValueAtTime(1, ctx.currentTime);
      narrationBus.connect(dcBlock);
      this.narrationBus = narrationBus;

      const effectsBus = ctx.createGain();
      effectsBus.gain.setValueAtTime(1, ctx.currentTime);
      effectsBus.connect(dcBlock);
      this.effectsBus = effectsBus;

      ctx.onstatechange = () => {
        this.emitState();
      };

      this.bindFirstGestureUnlock();
      return ctx;
    } catch {
      return null;
    }
  }

  /**
   * Synchronous iOS/macOS Safari gesture unlock:
   * 1. Ensures the single AudioContext exists inside the active user tap/click handler.
   * 2. Plays a 1-sample silent buffer synchronously BEFORE any `await` so iOS Safari
   *    unlocks CoreAudio within the caller stack frame.
   * 3. Kicks off `ctx.resume()` synchronously and retains the promise for callers.
   */
  public unlockSync(): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    try {
      if (!this.isUnlocked) {
        const silent = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
        const src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(ctx.destination);
        src.start(0);
        this.isUnlocked = true;
      }
      if (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') {
        const res = ctx.resume();
        if (res && typeof res.then === 'function') {
          this.pendingResumePromise = res
            .then(() => {
              this.emitState();
            })
            .catch(() => {})
            .finally(() => {
              this.pendingResumePromise = null;
            });
        }
      } else {
        this.emitState();
      }
      return ctx.state === 'running';
    } catch {
      return false;
    }
  }

  /**
   * iOS Safari & Chrome autoplay gesture unlock:
   * primes synchronously first, then awaits `ctx.resume()` when transitioning.
   */
  public async unlock(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    try {
      this.unlockSync();
      if (this.pendingResumePromise) {
        await this.pendingResumePromise;
      } else if (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') {
        await ctx.resume();
      }
      this.emitState();
      return ctx.state === 'running';
    } catch {
      return false;
    }
  }

  private bindFirstGestureUnlock(): void {
    if (this.gestureUnlockBound || typeof window === 'undefined') return;
    this.gestureUnlockBound = true;
    const onGesture = () => {
      if (this.ctx && (this.ctx.state === 'suspended' || (this.ctx.state as string) === 'interrupted')) {
        this.unlockSync();
      }
    };
    window.addEventListener('pointerdown', onGesture, { passive: true });
    window.addEventListener('touchstart', onGesture, { passive: true });
    window.addEventListener('touchend', onGesture, { passive: true });
    window.addEventListener('keydown', onGesture, { passive: true });
  }

  public getMusicBus(): GainNode | null {
    this.ensureContext();
    return this.musicBus;
  }

  /** Side-tap AnalyserNode on `musicBus` (fftSize <= 512, zero signal-path insertion). */
  public getMusicAnalyser(): AnalyserNode | null {
    this.ensureContext();
    return this.musicAnalyser;
  }

  /** Reads instantaneous normalized RMS amplitude [0..1] from the side-tap AnalyserNode. */
  public getMusicBusRmsEnergy01(): number {
    const analyser = this.musicAnalyser;
    if (!analyser || !this.analyserTimeData || typeof analyser.getByteTimeDomainData !== 'function') {
      return 0;
    }
    try {
      analyser.getByteTimeDomainData(this.analyserTimeData);
      let sumSq = 0;
      const len = this.analyserTimeData.length;
      for (let i = 0; i < len; i++) {
        const centered = (this.analyserTimeData[i] - 128) / 128;
        sumSq += centered * centered;
      }
      const rms = Math.sqrt(sumSq / Math.max(1, len));
      return Math.max(0, Math.min(1, rms * 3.2));
    } catch {
      return 0;
    }
  }

  /**
   * Smoothly engages or releases the 1-4 kHz speech-carving peaking dip on the music bus.
   */
  public setSpeechCarving(active: boolean, depthDb = -4.0, rampSec = 0.22): void {
    const ctx = this.ctx;
    const filter = this.speechCarveFilter;
    if (!ctx || !filter) return;
    const targetDb = active ? Math.max(-9, Math.min(0, depthDb)) : 0;
    const now = ctx.currentTime;
    try {
      filter.gain.cancelScheduledValues(now);
      filter.gain.setValueAtTime(filter.gain.value, now);
      filter.gain.linearRampToValueAtTime(targetDb, now + Math.max(0.05, rampSec));
    } catch {
      filter.gain.value = targetDb;
    }
  }

  /**
   * Returns browser-reported Web Audio hardware output pipeline latency in seconds
   * (`baseLatency + outputLatency`) for <= 100 ms read-along highlight compensation.
   */
  public getHardwareOutputLatencySec(): number {
    const ctx = this.ctx;
    if (!ctx) return 0;
    const base = typeof ctx.baseLatency === 'number' && Number.isFinite(ctx.baseLatency) ? ctx.baseLatency : 0;
    const out =
      typeof (ctx as AudioContext & { outputLatency?: number }).outputLatency === 'number' &&
      Number.isFinite((ctx as AudioContext & { outputLatency?: number }).outputLatency)
        ? (ctx as AudioContext & { outputLatency: number }).outputLatency
        : 0;
    return Math.max(0, Math.min(0.5, base + out));
  }

  public getNarrationBus(): GainNode | null {
    this.ensureContext();
    return this.narrationBus;
  }

  public isNarrationElementAttached(el: HTMLMediaElement | null | undefined): boolean {
    if (!el) return false;
    return this.attachedNarrationElements.has(el);
  }

  public markNarrationElementAttached(el: HTMLMediaElement): void {
    this.attachedNarrationElements.add(el);
  }

  /**
   * Synchronously routes a clean narration <audio> element (e.g. recorded Hit Chaurasi MP3)
   * directly into `narrationBus` without needing `naadAcoustics` loaded yet, so Web Audio
   * hardware output latency (`baseLatency + outputLatency`) applies from millisecond 0.
   */
  public attachCleanNarrationElement(audioEl: HTMLMediaElement): boolean {
    if (typeof window === 'undefined' || this.attachedNarrationElements.has(audioEl)) {
      return this.attachedNarrationElements.has(audioEl);
    }
    // Safari / iOS WebKit: never hijack <audio> with MediaElementAudioSourceNode, which stalls
    // metadata/currentTime at 0:00 or outputs silence whenever AudioContext suspends/interrupts or
    // streams 206 byte-range MP3 / object URLs. Native AVFoundation playback handles MP3/TTS cleanly.
    if (isSafariWebKit()) {
      return false;
    }
    this.unlockSync();
    const ctx = this.ensureContext();
    if (!ctx || ctx.state === 'closed') return false;
    try {
      const source = ctx.createMediaElementSource(audioEl);
      this.attachedNarrationElements.add(audioEl);
      const narOut = this.narrationBus || ctx.destination;
      source.connect(narOut);
      return true;
    } catch {
      return false;
    }
  }

  public getEffectsBus(): GainNode | null {
    this.ensureContext();
    return this.effectsBus;
  }

  public getMasterDestination(): AudioNode | null {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    return this.dcBlockFilter || this.masterLimiter || ctx.destination;
  }

  public getDebugBusInfo(): { hasDcBlock: boolean } {
    return {
      hasDcBlock: Boolean(this.dcBlockFilter),
    };
  }

  public setChannelVolume(channel: 'music' | 'narration' | 'effects', linearGain: number, rampSec = 0.08): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const target = Math.max(0, Math.min(1.2, linearGain));
    const node =
      channel === 'music'
        ? this.musicBus
        : channel === 'narration'
          ? this.narrationBus
          : this.effectsBus;
    if (!node) return;
    const now = ctx.currentTime;
    try {
      node.gain.cancelScheduledValues(now);
      node.gain.setTargetAtTime(target, now, Math.max(0.015, rampSec / 3));
    } catch {
      node.gain.value = target;
    }
  }
}

export const sharedAudioContext = new SharedAudioContextManager();

/**
 * Converts a loudness value (LUFS) to a safe linear gain trim relative to a target LUFS.
 * Clamped to [-12 dB, +6 dB] so soft ambient recordings never clip and loud tracks stay serene.
 */
export function computeLufsTrimGain(trackLufs: number | undefined, targetLufs = -18): number {
  if (typeof trackLufs !== 'number' || !Number.isFinite(trackLufs)) return 1;
  const deltaDb = Math.max(-12, Math.min(6, targetLufs - trackLufs));
  return Math.pow(10, deltaDb / 20);
}

/**
 * Converts a negative attenuation dB value (e.g., -14 dB) to linear gain multiplier.
 */
export function dbToLinearGain(db: number): number {
  if (!Number.isFinite(db)) return 1;
  return Math.pow(10, db / 20);
}

/**
 * Perceptual volume taper (cubic/quadratic blend) so low slider settings (10%–30%)
 * give fine control for quiet sacred reading ambience.
 */
export function perceptualSliderToGain(slider01: number): number {
  const clamped = Math.max(0, Math.min(1, slider01));
  if (clamped <= 0.001) return 0;
  return Math.pow(clamped, 1.65);
}

/**
 * Equal-power crossfade curves: avoids the -3 dB volume dip in the middle of transitions.
 */
export function computeEqualPowerCrossfade(progress01: number): { outGain: number; inGain: number } {
  const t = Math.max(0, Math.min(1, progress01));
  return {
    outGain: Math.cos(t * Math.PI * 0.5),
    inGain: Math.sin(t * Math.PI * 0.5),
  };
}

/**
 * Click-free AudioParam gain ramp helper (ends at exact `targetGain`, including exact `0`).
 * Never uses `cancelAndHoldAtTime` so Chromium, Firefox, and Safari/WebKit behave identically.
 */
export function rampGainSmoothly(
  param: AudioParam,
  ctx: AudioContext,
  targetGain: number,
  durationSec = 0.06,
  mode: 'linear' | 'target' = 'linear'
): void {
  const now = ctx.currentTime;
  const dur = Math.max(0.015, durationSec);
  const clampedTarget = Math.max(0, targetGain);
  try {
    if (mode === 'target') {
      param.setTargetAtTime(clampedTarget, now, Math.max(0.012, dur / 4));
    } else {
      const safeCurrent = Number.isFinite(param.value) ? Math.max(0, param.value) : 0;
      param.cancelScheduledValues(now);
      param.setValueAtTime(safeCurrent, now);
      param.linearRampToValueAtTime(clampedTarget, now + dur);
    }
  } catch {
    param.value = clampedTarget;
  }
}

/**
 * Generates an equal-power smooth gain curve (`Float32Array`) for Web Audio
 * `AudioParam.setValueCurveAtTime`, preventing ducking pumping artifacts.
 */
export function generateEqualPowerCurve(fromGain: number, toGain: number, steps = 32): Float32Array {
  const count = Math.max(4, Math.min(256, Math.round(steps)));
  const curve = new Float32Array(count);
  const start = Math.max(0.0001, fromGain);
  const end = Math.max(0.0001, toGain);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    // Smooth cosine/sine S-curve (equal-power amplitude transition)
    const w = Math.sin(t * Math.PI * 0.5);
    const wSq = w * w;
    curve[i] = start + (end - start) * wSq;
  }
  return curve;
}

export interface LufsDuckingInput {
  /** Measured ITU-R BS.1770 integrated LUFS of narration (default -16.0 LUFS). */
  narrationLufs?: number;
  /** Effective integrated LUFS of the music bed after track LUFS trim & user slider (default -18.0 LUFS). */
  musicEffectiveLufs?: number;
  /** Desired loudness separation in LU (default 15 LU per AES ambience-under-speech target). */
  targetLu?: number;
  /** WCAG 1.4.7 Level AAA Clear Voice accessibility mode (>= 20 dB separation). */
  clearVoiceMode?: boolean;
  /** User explicit override permitting separation below 10 LU (default false). */
  allowBelow10LuOverride?: boolean;
}

export interface LufsDuckingResult {
  /** Required additional attenuation to apply to music bus in dB (<= 0). */
  attenuationDb: number;
  /** Linear gain multiplier corresponding to `attenuationDb`. */
  linearGain: number;
  /** Enforced target separation in LU/dB after Clear Voice & 10 LU floor clamping. */
  enforcedSeparationLu: number;
  /** Resulting music loudness under narration in LUFS. */
  resultingMusicLufs: number;
  /** Resulting speech-minus-music separation in LU. */
  resultingSeparationLu: number;
}

export const DEFAULT_NARRATION_LUFS = -16.0;
export const DEFAULT_DUCKING_SEPARATION_LU = 15.0;
export const HARD_MIN_DUCKING_SEPARATION_LU = 10.0;
export const CLEAR_VOICE_MIN_SEPARATION_DB = 20.0;

/**
 * Part A2 ITU-R BS.1770 / EBU R128 LUFS-Differential Ducking Math:
 * - Default separation >= 15 LU (Torcoli et al. AES ambience-under-speech).
 * - Never below 10 LU unless `allowBelow10LuOverride` is explicitly enabled.
 * - WCAG 1.4.7 Clear Voice enforces >= 20 dB speech-over-background separation.
 */
export function computeLufsDuckingAttenuationDb(input: LufsDuckingInput): LufsDuckingResult {
  const narrLufs =
    typeof input.narrationLufs === 'number' && Number.isFinite(input.narrationLufs)
      ? input.narrationLufs
      : DEFAULT_NARRATION_LUFS;
  const musicLufs =
    typeof input.musicEffectiveLufs === 'number' && Number.isFinite(input.musicEffectiveLufs)
      ? input.musicEffectiveLufs
      : -18.0;

  let desiredSep =
    typeof input.targetLu === 'number' && Number.isFinite(input.targetLu)
      ? input.targetLu
      : DEFAULT_DUCKING_SEPARATION_LU;

  if (input.clearVoiceMode) {
    desiredSep = Math.max(CLEAR_VOICE_MIN_SEPARATION_DB, desiredSep);
  } else if (!input.allowBelow10LuOverride) {
    desiredSep = Math.max(HARD_MIN_DUCKING_SEPARATION_LU, desiredSep);
  } else {
    desiredSep = Math.max(4.0, desiredSep);
  }
  desiredSep = Math.min(30.0, desiredSep);

  const desiredMusicLufs = narrLufs - desiredSep;
  // Never boost music during ducking — only attenuate when current music is louder than desired ceiling
  const attenuationDb = Math.min(0, Number((desiredMusicLufs - musicLufs).toFixed(2)));
  const resultingMusicLufs = Number((musicLufs + attenuationDb).toFixed(2));
  const resultingSeparationLu = Number((narrLufs - resultingMusicLufs).toFixed(2));

  return {
    attenuationDb,
    linearGain: dbToLinearGain(attenuationDb),
    enforcedSeparationLu: desiredSep,
    resultingMusicLufs,
    resultingSeparationLu,
  };
}
