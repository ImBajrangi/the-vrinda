/**
 * Vrindopnishad Global In-House Music Engine (Dual-Deck FSM + Ducking + Crossfade)
 *
 * Guarantees:
 * - Single persistent instance across all SPA navigation; zero overlapping or leaked decks.
 * - Deterministic FSM (`IDLE | LOADING | READY | PLAYING | CROSSFADING | PAUSED | BUFFERING | RETRYING | STOPPED | ERROR`)
 *   protected by monotonic `transitionToken` so async races can never revive stale audio.
 * - Dual-Deck (A/B) equal-power crossfades (0–8s, default 3s), -18 LUFS normalization,
 *   sample-accurate AudioBuffer gapless looping (<=45s) & overlap crossfade (>45s),
 *   and zero-KB built-in studio procedural acoustic decks when `synthesisPreset` is used.
 * - Read-only observer of `sacredAudioEngine.ts`: smoothly ducks music (`-14 dB` default + warm
 *   2.6 kHz lowpass) whenever narration speaks and restores gently on pause/end without EVER
 *   mutating narration timing, active progress bar, or focused-stanza highlighting.
 * - Sleep timer with smooth 10s fade-out, Reading Mode idle inactivity auto-pause,
 *   iOS Safari interruption handling, offline Cache Storage fallback, and Media Session bridge.
 */

import {
  computeEqualPowerCrossfade,
  computeLufsDuckingAttenuationDb,
  computeLufsTrimGain,
  dbToLinearGain,
  DEFAULT_NARRATION_LUFS,
  generateEqualPowerCurve,
  isSafariWebKit,
  perceptualSliderToGain,
  rampGainSmoothly,
  sharedAudioContext,
} from './sharedAudioContext';
import { unlockWebAudioOnGesture } from './audioGesturePrimer';
import { getSharedReverbSendBus } from './reverbBus';
import {
  buildEqualPowerFadeOutCurve,
  createDeckGainChain,
  disconnectDeckGainChain,
  scheduleAudioClockCompletion,
  scheduleDeckMicroRetire,
  scheduleDualGainCrossfade,
  type AudioClockTimerHandle,
  type DeckGainChain,
} from './crossfadeScheduler';
import {
  startAdaptiveLookaheadScheduler,
  VoiceLifecycleTracker,
} from './lookaheadScheduler';
import {
  decodeBufferCache,
  startPingPongGaplessBufferDeck,
  type GaplessBufferDeckHandle,
} from './decodeBufferCache';
import { getCatalogSync, loadMusicCatalog } from './musicCatalog';
import {
  getMusicPreferencesSync,
  loadMusicPreferencesAsync,
  recordRecentTrack,
  subscribeMusicPreferences,
  syncMusicPreferencesFromCloud,
  updateMusicPreferences,
} from './musicPreferences';
import { resolveMusicForContext } from './musicRulesEngine';
import {
  isTrackOfflineSync,
  resolveCachedOfflineAudioUrl,
} from './offlineMusicCache';
import { recordMusicEvent } from './musicTelemetry';
import {
  buildMusicTrackMediaState,
  updateMediaSessionMetadata,
  type MediaSessionHandlers,
} from './mediaSessionBridge';
import { setWebAudioSessionPlaybackMode } from './iosAudioSessionKeepAlive';
import {
  getAudioEngineSnapshot,
  pauseAudioNow,
  resumeAudioNow,
  seekAudioNow,
  setNarrationVolume as setSacredNarrationVolume,
  setSacredBluetoothOffsetMs,
  subscribeAudioEngine,
} from '../utils/sacredAudioEngine';
import { naadAcoustics } from '../utils/naadAcoustics';
import { lookupMeasuredNarrationLufs } from '../data/measuredAudioLoudness';
import {
  isTrackEligibleForReadingMode,
  validateTrackForPublish,
  validateTrackLicense,
  type ChromaticSaKey,
  type ContentMusicContext,
  type MusicCatalogBundle,
  type MusicEngineSnapshot,
  type MusicEngineState,
  type MusicPlaylist,
  type MusicRuleResolution,
  type MusicSynthesisPreset,
  type MusicTrack,
  type ReferencePitchHz,
  type SleepTimerSnapshot,
  type SoundProfile,
  type UserMusicPreferences,
} from '../types/music';

type EngineListener = (snapshot: MusicEngineSnapshot) => void;

interface ResolvedAudioSource {
  url: string | null;
  kbps: number | null;
  isProcedural: boolean;
}

export interface ProceduralDeckHandle {
  stopImmediate: () => void;
  gainNode: GainNode;
  getDiagnostics?: () => {
    activeTransientNodes: number;
    scheduledNotes: number;
    createdNodes?: number;
    disconnectedNodes?: number;
    peakLiveNodes?: number;
  };
  stepSchedulerNow?: () => void;
}

interface ActiveDeckRuntime {
  id: 'A' | 'B';
  track: MusicTrack | null;
  audioEl: HTMLAudioElement | null;
  mediaSource: MediaElementAudioSourceNode | null;
  bufferDeck: GaplessBufferDeckHandle | null;
  procedural: ProceduralDeckHandle | null;
  customMount: ((ctx: AudioContext, outputNode: AudioNode) => ProceduralDeckHandle) | null;
  gainChain: DeckGainChain | null;
  objectUrl: string | null;
  fallbackVolume: number;
  startEpochMs: number;
  pausedOffsetSec: number;
  isGaplessBuffer: boolean;
}

interface RetiringDeckRuntime {
  deckSnapshot: ActiveDeckRuntime;
  timerHandle: AudioClockTimerHandle | null;
  fallbackTimer: ReturnType<typeof setTimeout> | null;
}

const DEFAULT_SLEEP_TIMER: SleepTimerSnapshot = {
  active: false,
  paused: false,
  mode: 'off',
  totalMinutes: 0,
  remainingSec: 0,
  remainingMs: 0,
  endsAt: null,
  fadeSec: 12,
  fadingOut: false,
};

/**
 * Adaptive codec & bitrate selection respecting browser capabilities,
 * `navigator.connection` (2g/3g/saveData), and user Data-Saver preference.
 */
export function selectTrackAudioSource(
  track: MusicTrack,
  prefs: Pick<UserMusicPreferences, 'dataSaver'>
): ResolvedAudioSource {
  const variants = track.audioVariants;
  const hasAnyUrl = Boolean(
    variants &&
      (variants.low?.opus ||
        variants.low?.aac ||
        variants.low?.mp3 ||
        variants.standard?.opus ||
        variants.standard?.aac ||
        variants.standard?.mp3 ||
        variants.high?.opus ||
        variants.high?.aac ||
        variants.high?.mp3)
  );

  if (!hasAnyUrl) {
    return { url: null, kbps: null, isProcedural: Boolean(track.synthesisPreset) };
  }

  let effectiveType = '4g';
  let browserSaveData = false;
  if (typeof navigator !== 'undefined') {
    const conn = (navigator as unknown as { connection?: { effectiveType?: string; saveData?: boolean } }).connection;
    if (conn) {
      if (conn.effectiveType) effectiveType = conn.effectiveType;
      browserSaveData = Boolean(conn.saveData);
    }
  }

  const preferLow = prefs.dataSaver || browserSaveData || effectiveType === 'slow-2g' || effectiveType === '2g' || effectiveType === '3g';
  const tier = preferLow
    ? variants.low || variants.standard || variants.high
    : variants.standard || variants.high || variants.low;

  if (!tier) {
    return { url: null, kbps: null, isProcedural: Boolean(track.synthesisPreset) };
  }

  let supportsOpus = false;
  let supportsAac = true;
  if (typeof document !== 'undefined') {
    try {
      const probe = document.createElement('audio');
      supportsOpus = Boolean(probe.canPlayType('audio/webm; codecs="opus"'));
      supportsAac = Boolean(probe.canPlayType('audio/mp4; codecs="mp4a.40.2"'));
    } catch {}
  }

  // Gapless safety: for loopable tracks, always prefer Opus/OGG over encoder-padded AAC/MP3
  const chosenUrl = track.loopable
    ? tier.opus || (supportsOpus && tier.opus) || null
    : (supportsOpus && tier.opus) ||
      (supportsAac && tier.aac) ||
      tier.mp3 ||
      tier.aac ||
      tier.opus ||
      null;

  return {
    url: chosenUrl,
    kbps: tier.kbps || 128,
    isProcedural: !chosenUrl && Boolean(track.synthesisPreset),
  };
}

class VrindopnishadMusicEngine {
  private listeners = new Set<EngineListener>();
  private catalog: MusicCatalogBundle = getCatalogSync();
  private prefs: UserMusicPreferences = getMusicPreferencesSync();

  private state: MusicEngineState = 'IDLE';
  private activeDeckId: 'A' | 'B' = 'A';
  private decks: Record<'A' | 'B', ActiveDeckRuntime>;
  private activePlaylistId: string | null = null;
  private queueTrackIds: string[] = [];
  private currentTime = 0;
  private duration = 0;
  private isDucked = false;
  private activeNarrationLufs = DEFAULT_NARRATION_LUFS;
  private activeDuckingAttenuationDb = 0;
  private effectiveLoudnessSeparationLu = 15.0;
  private isSilentContext = false;
  private isOfflineTrack = false;
  private activeBitrateKbps: number | null = null;
  private userLockedTrack = false;
  private explicitListeningTrackId: string | null = null;
  private suggestedResolution: MusicRuleResolution | null = null;
  private lastResolution: MusicRuleResolution | null = null;
  private lastContentContext: ContentMusicContext | null = null;
  private retryAttempt = 0;
  private errorMessage: string | null = null;
  private autoplayBlocked = false;

  private sleepTimer: SleepTimerSnapshot = { ...DEFAULT_SLEEP_TIMER };
  private sleepFadeMultiplier = 1;
  private sleepTimerFadeCompletion: AudioClockTimerHandle | null = null;
  private sleepFadeToken = 0;
  private mediaSessionSyncEpoch = 0;
  private pinkNoiseSource: AudioBufferSourceNode | null = null;
  private pinkNoiseFilter: BiquadFilterNode | null = null;
  private pinkNoiseGain: GainNode | null = null;

  // Web Audio channel nodes under sharedAudioContext.getMusicBus()
  private channelGain: GainNode | null = null;
  private warmFilter: BiquadFilterNode | null = null;
  private duckGain: GainNode | null = null;
  private duckCurveEndAudioTime = 0;
  private sleepGain: GainNode | null = null;

  // Monotonic token prevents async overlap / race conditions
  private transitionToken = 0;
  private crossfadeCompletion: AudioClockTimerHandle | null = null;
  private fallbackCrossfadeTimer: ReturnType<typeof setInterval> | null = null;
  private retiringDecks = new Set<RetiringDeckRuntime>();
  private cachedSnapshot: MusicEngineSnapshot | null = null;
  private lastEmittedSecond = -1;
  private totalTransitions = 0;
  private abruptCutsPrevented = 0;
  private clockTimer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private duckRestoreTimer: ReturnType<typeof setTimeout> | null = null;
  private idleCheckTimer: ReturnType<typeof setInterval> | null = null;
  private lastUserActivityMs = Date.now();
  private playSessionStartMs = 0;
  private preloadedNextUrl: string | null = null;
  private preloadEl: HTMLAudioElement | null = null;
  private pausedByInterruption = false;
  private initialized = false;
  private narrationHandlersOverride: { onNext?: () => void; onPrev?: () => void } = {};

  constructor() {
    this.decks = {
      A: this.createEmptyDeck('A'),
      B: this.createEmptyDeck('B'),
    };
  }

  private createEmptyDeck(id: 'A' | 'B'): ActiveDeckRuntime {
    return {
      id,
      track: null,
      audioEl: null,
      mediaSource: null,
      bufferDeck: null,
      procedural: null,
      customMount: null,
      gainChain: null,
      objectUrl: null,
      fallbackVolume: 0,
      startEpochMs: 0,
      pausedOffsetSec: 0,
      isGaplessBuffer: false,
    };
  }

  /**
   * Diagnostic telemetry for automated QA (rapid switching, zero-leak 2h endurance, background crossfade).
   */
  public getEngineDiagnostics(): {
    state: MusicEngineState;
    activeDeckId: 'A' | 'B';
    retiringDeckCount: number;
    activeTransientNodes: number;
    scheduledNotes: number;
    totalTransitions: number;
    abruptCutsPrevented: number;
    cachedBufferCount: number;
    cachedBufferBytes: number;
    cacheBudgetBytes: number;
    hasDcBlock: boolean;
    audioContextState: string;
  } {
    const active = this.getActiveDeck();
    const procDiag = active.procedural?.getDiagnostics?.() || { activeTransientNodes: 0, scheduledNotes: 0 };
    const busInfo = sharedAudioContext.getDebugBusInfo();
    const cacheInfo = decodeBufferCache.getStats();
    return {
      state: this.state,
      activeDeckId: this.activeDeckId,
      retiringDeckCount: this.retiringDecks.size,
      activeTransientNodes: procDiag.activeTransientNodes,
      scheduledNotes: procDiag.scheduledNotes,
      totalTransitions: this.totalTransitions,
      abruptCutsPrevented: this.abruptCutsPrevented,
      cachedBufferCount: cacheInfo.count,
      cachedBufferBytes: cacheInfo.totalBytes,
      cacheBudgetBytes: cacheInfo.budgetBytes,
      hasDcBlock: busInfo.hasDcBlock,
      audioContextState: sharedAudioContext.getState(),
    };
  }

  public init(): void {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    this.prefs = getMusicPreferencesSync();
    loadMusicPreferencesAsync().then((p) => {
      this.prefs = p;
      this.applyChannelVolumes();
      this.emit();
    }).catch(() => {});

    subscribeMusicPreferences((p) => {
      const prevTuning = this.prefs.tuningHz;
      const prevProfile = this.prefs.soundProfile;
      const prevPink = this.prefs.sleepPinkNoise;
      this.prefs = p;
      setSacredBluetoothOffsetMs(p.bluetoothOffsetMs);
      this.applyChannelVolumes();
      if (this.isDucked) {
        this.applyDuckingGain(true);
      }
      if (p.tuningHz !== prevTuning) {
        naadAcoustics.setTuningHz(p.tuningHz);
      }
      if (p.soundProfile !== prevProfile || p.sleepPinkNoise !== prevPink) {
        this.syncPinkNoiseLayer();
      }
      this.emit();
    });

    loadMusicCatalog().then((bundle) => {
      this.catalog = bundle;
      if (this.lastContentContext) {
        this.applyContentContext(this.lastContentContext);
      }
      this.emit();
    }).catch(() => {});

    // Sync cloud preferences silently if signed in
    syncMusicPreferencesFromCloud().catch(() => {});

    // Observe Narration engine read-only for smooth LUFS auto-ducking & Media Session priority
    subscribeAudioEngine((narSnap) => {
      const measuredLufs = lookupMeasuredNarrationLufs(narSnap.src || narSnap.padId);
      if (measuredLufs !== null) {
        this.activeNarrationLufs = measuredLufs;
      } else {
        this.activeNarrationLufs = DEFAULT_NARRATION_LUFS;
      }
      const shouldDuck = Boolean(
        narSnap.isPlaying && !narSnap.isBuffering && (narSnap.mode === 'audio' || narSnap.mode === 'speech')
      );
      this.setNarrationDucking(shouldDuck);
      // Enforce Reading Mode guard immediately if narration stops while a listening-only kirtan track plays
      if (!shouldDuck && this.isInReadingMode()) {
        const cur = this.getActiveDeck().track;
        if (cur && !isTrackEligibleForReadingMode(cur).eligible && this.isPlayingState()) {
          const safe = this.pickReadingSafeFallbackTrack();
          if (safe) {
            void this.playTrack(safe.id, { userInitiated: false });
          } else {
            this.pause({ softFadeSec: 0.8 });
          }
        }
      }
      this.syncMediaSession();
    });

    // Listen for iOS Safari audio interruptions (calls, Siri, lock screen, other apps)
    sharedAudioContext.subscribeState((ctxState) => {
      if (ctxState === 'interrupted') {
        if (this.isPlayingState()) {
          this.pausedByInterruption = true;
          this.pause({ softFadeSec: 0.12 });
        } else {
          this.emit();
        }
      } else if (ctxState === 'running' && this.pausedByInterruption) {
        this.pausedByInterruption = false;
        void this.resume();
      } else {
        this.emit();
      }
    });

    // Online recovery & tab visibility
    window.addEventListener('online', () => {
      if (this.state === 'RETRYING' || this.state === 'ERROR') {
        const cur = this.getActiveDeck().track;
        if (cur) {
          this.retryAttempt = 0;
          void this.playTrack(cur.id, { userInitiated: false });
        }
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.prefs.pauseOnTabHide && this.isPlayingState()) {
        const narSnap = getAudioEngineSnapshot();
        if (!narSnap.isPlaying) {
          this.pause({ softFadeSec: 0.6 });
        }
      } else if (!document.hidden && this.isPlayingState()) {
        // Reconcile display progress immediately once tab returns visible
        this.lastEmittedSecond = -1;
        this.emit();
      }
    });

    // Reading Mode user inactivity tracker
    const markActivity = () => {
      this.lastUserActivityMs = Date.now();
    };
    window.addEventListener('pointerdown', markActivity, { passive: true });
    window.addEventListener('keydown', markActivity, { passive: true });
    window.addEventListener('scroll', markActivity, { passive: true });
    window.addEventListener('touchstart', markActivity, { passive: true });

    if (this.idleCheckTimer) {
      clearInterval(this.idleCheckTimer);
    }
    this.idleCheckTimer = setInterval(() => {
      this.checkIdleAutoPause();
    }, 15000);
    (this.idleCheckTimer as unknown as { unref?: () => void })?.unref?.();

    // Register scoped offline Service Worker cleanly on production/supported origins
    if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    }
  }

  public setNarrationTransportHooks(hooks: { onNext?: () => void; onPrev?: () => void }): void {
    this.narrationHandlersOverride = hooks;
  }

  public getCatalog(): MusicCatalogBundle {
    return this.catalog;
  }

  public async refreshCatalog(options?: { previewDrafts?: boolean; authToken?: string }): Promise<MusicCatalogBundle> {
    this.catalog = await loadMusicCatalog({ forceRefresh: true, ...options });
    if (this.lastContentContext) {
      this.applyContentContext(this.lastContentContext);
    }
    this.emit();
    return this.catalog;
  }

  public getAllPlaylists(): MusicPlaylist[] {
    return [...this.catalog.playlists, ...(this.prefs.userPlaylists || [])];
  }

  public getTrackById(trackId: string): MusicTrack | undefined {
    return this.catalog.tracks.find((t) => t.id === trackId || t.slug === trackId);
  }

  private buildSnapshot(): MusicEngineSnapshot {
    const active = this.getActiveDeck();
    const readingMode = this.isInReadingMode();
    const effectiveProfile: SoundProfile =
      readingMode && this.prefs.soundProfile === 'devotional_uplift' ? 'calm' : this.prefs.soundProfile;
    return {
      state: this.state,
      activeDeck: this.activeDeckId,
      currentTrack: active.track,
      activePlaylistId: this.activePlaylistId,
      queueTrackIds: [...this.queueTrackIds],
      currentTime: this.currentTime,
      duration: this.duration,
      isPlaying: this.isPlayingState(),
      autoplayBlocked: this.autoplayBlocked,
      isBuffering: this.state === 'LOADING' || this.state === 'BUFFERING' || this.state === 'RETRYING',
      isDucked: this.isDucked,
      isPinkNoiseActive: Boolean(this.pinkNoiseSource),
      activeDuckingAttenuationDb: this.activeDuckingAttenuationDb,
      effectiveLoudnessSeparationLu: this.effectiveLoudnessSeparationLu,
      activeNarrationLufs: this.activeNarrationLufs,
      isReadingModeContext: readingMode,
      activeSoundProfile: effectiveProfile,
      hardwareOutputLatencyMs: Math.round(sharedAudioContext.getHardwareOutputLatencySec() * 1000),
      isMuted: this.prefs.voiceOnly || this.prefs.musicVolume <= 0.005,
      isSilentContext: this.isSilentContext,
      isOfflineTrack: this.isOfflineTrack,
      usingWebAudio: Boolean(this.channelGain),
      audioContextState: sharedAudioContext.getState(),
      activeBitrateKbps: this.activeBitrateKbps,
      userLockedTrack: this.userLockedTrack,
      suggestedResolution: this.suggestedResolution,
      lastResolution: this.lastResolution,
      sleepTimer: { ...this.sleepTimer },
      retryAttempt: this.retryAttempt,
      errorMessage: this.errorMessage,
      preferences: { ...this.prefs },
    };
  }

  /**
   * Returns a referentially stable snapshot (rebuilt only on `emit()`) for React 19
   * `useSyncExternalStore` selector subscriptions with zero tearing or unnecessary renders.
   */
  public getSnapshot(): MusicEngineSnapshot {
    if (!this.cachedSnapshot) {
      this.cachedSnapshot = this.buildSnapshot();
    }
    return this.cachedSnapshot;
  }

  public isInReadingMode(): boolean {
    const nar = getAudioEngineSnapshot();
    const narrationSpeaking = Boolean(nar.isPlaying && (nar.mode === 'audio' || nar.mode === 'speech'));
    if (narrationSpeaking) return false;
    const surface = this.lastContentContext?.surface;
    if (surface === 'music') return false;
    if (this.explicitListeningTrackId && this.getActiveDeck().track?.id === this.explicitListeningTrackId) {
      return false;
    }
    if (!surface || surface === 'home' || surface === 'dhyana') {
      // Even on home/dhyana, honor Focus profile strictness
      return this.prefs.soundProfile === 'focus';
    }
    return true;
  }

  private pickReadingSafeFallbackTrack(): MusicTrack | null {
    const eligible = this.catalog.tracks.filter(
      (t) => t.status === 'published' && isTrackEligibleForReadingMode(t).eligible
    );
    const preferred = eligible.find((t) => t.soundProfile === this.prefs.soundProfile || t.isDefaultFallback);
    return preferred || eligible[0] || null;
  }

  public subscribe(listener: EngineListener): () => void {
    this.init();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.buildSnapshot();
    this.cachedSnapshot = snap;
    this.listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch {}
    });
  }

  private isPlayingState(): boolean {
    return this.state === 'PLAYING' || this.state === 'CROSSFADING';
  }

  private getActiveDeck(): ActiveDeckRuntime {
    return this.decks[this.activeDeckId];
  }

  private getInactiveDeck(): ActiveDeckRuntime {
    return this.decks[this.activeDeckId === 'A' ? 'B' : 'A'];
  }

  private ensureWebAudioBus(): boolean {
    const ctx = sharedAudioContext.ensureContext();
    const musicBus = sharedAudioContext.getMusicBus();
    if (!ctx || !musicBus) return false;

    if (!this.channelGain) {
      const channelGain = ctx.createGain();
      const warmFilter = ctx.createBiquadFilter();
      warmFilter.type = 'lowpass';
      warmFilter.frequency.setValueAtTime(18000, ctx.currentTime);
      warmFilter.Q.setValueAtTime(0.7, ctx.currentTime);

      const duckGain = ctx.createGain();
      duckGain.gain.setValueAtTime(1, ctx.currentTime);

      const sleepGain = ctx.createGain();
      sleepGain.gain.setValueAtTime(1, ctx.currentTime);

      channelGain.connect(warmFilter);
      warmFilter.connect(duckGain);
      duckGain.connect(sleepGain);
      sleepGain.connect(musicBus);

      // Post-fader shared stereo sanctuary reverb: inherits deck crossfade, retire ramp,
      // master volume slider, narration ducking, and sleep fade cleanly with zero t=0 slams.
      const reverbSend = getSharedReverbSendBus();
      if (reverbSend && reverbSend !== musicBus) {
        const masterReverbSend = ctx.createGain();
        masterReverbSend.gain.setValueAtTime(0.24, ctx.currentTime);
        sleepGain.connect(masterReverbSend);
        masterReverbSend.connect(reverbSend);
      }

      this.channelGain = channelGain;
      this.warmFilter = warmFilter;
      this.duckGain = duckGain;
      this.sleepGain = sleepGain;
      this.applyChannelVolumes();
    }

    return true;
  }

  private getTargetMusicLinearGain(): number {
    if (this.prefs.voiceOnly || !this.prefs.musicEnabled) return 0;
    return perceptualSliderToGain(this.prefs.musicVolume);
  }

  private applyChannelVolumes(): void {
    const targetMusic = this.getTargetMusicLinearGain();
    const ctx = sharedAudioContext.ensureContext();

    if (ctx && this.channelGain) {
      const now = ctx.currentTime;
      try {
        this.channelGain.gain.cancelScheduledValues(now);
        this.channelGain.gain.setTargetAtTime(targetMusic, now, 0.06);
      } catch {
        this.channelGain.gain.value = targetMusic;
      }
    }
    // Synchronize any unattached <audio> decks (native Safari AVFoundation streaming or non-WebAudio fallback)
    const duckMult = this.isDucked ? dbToLinearGain(this.prefs.duckingDb) : 1;
    for (const id of ['A', 'B'] as const) {
      const d = this.decks[id];
      if (d.audioEl && !d.mediaSource) {
        const targetLufs = d.track?.collectionCategory === 'album' ? -14.5 : -18;
        const trim = computeLufsTrimGain(d.track?.loudnessLufs, targetLufs);
        d.audioEl.volume = Math.max(
          0,
          Math.min(1, d.fallbackVolume * targetMusic * duckMult * this.sleepFadeMultiplier * trim)
        );
      }
    }

    sharedAudioContext.setChannelVolume('narration', perceptualSliderToGain(this.prefs.narrationVolume), 0.06);
    setSacredNarrationVolume(perceptualSliderToGain(this.prefs.narrationVolume));
    sharedAudioContext.setChannelVolume('effects', perceptualSliderToGain(this.prefs.effectsVolume), 0.06);
  }

  /**
   * Smoothly lowers music during narration using ITU-R BS.1770 LUFS-differential ducking
   * (default >= 15 LU, hard floor >= 10 LU, WCAG 1.4.7 Clear Voice >= 20 dB),
   * equal-power curves (attack 200 ms, hold 400 ms, release 1100 ms), and 1-4 kHz speech carving.
   */
  public setNarrationDucking(active: boolean): void {
    if (this.duckRestoreTimer) {
      clearTimeout(this.duckRestoreTimer);
      this.duckRestoreTimer = null;
    }

    if (active) {
      if (this.isDucked) return;
      this.isDucked = true;
      this.applyDuckingGain(true);
      this.emit();
      return;
    }

    if (!this.isDucked) return;
    // Hold 400 ms (300-500 ms window) prevents pumping across brief speech pauses
    this.duckRestoreTimer = setTimeout(() => {
      this.duckRestoreTimer = null;
      this.isDucked = false;
      this.applyDuckingGain(false);
      this.emit();
    }, 400);
    (this.duckRestoreTimer as unknown as { unref?: () => void })?.unref?.();
  }

  private computeCurrentDuckingMath() {
    // Active deck is LUFS-trimmed toward -18 LUFS; factor in user music slider offset (relative to 0.35 nominal)
    const sliderLinear = Math.max(0.05, perceptualSliderToGain(this.prefs.musicVolume));
    const sliderDb = 20 * Math.log10(sliderLinear / Math.max(0.05, perceptualSliderToGain(0.35)));
    const musicEffectiveLufs = -18.0 + sliderDb;
    return computeLufsDuckingAttenuationDb({
      narrationLufs: this.activeNarrationLufs,
      musicEffectiveLufs,
      targetLu: this.prefs.targetDuckingLu,
      clearVoiceMode: this.prefs.clearVoiceMode,
      allowBelow10LuOverride: this.prefs.allowDuckingOverride,
    });
  }

  private applyDuckingGain(ducked: boolean): void {
    const math = this.computeCurrentDuckingMath();
    this.activeDuckingAttenuationDb = ducked ? math.attenuationDb : 0;
    this.effectiveLoudnessSeparationLu = math.enforcedSeparationLu;

    const targetGain = ducked ? math.linearGain : 1.0;
    const attackSec = 0.22; // 150-300 ms attack
    const releaseSec = 1.1; // 800-1500 ms release
    const rampSec = ducked ? attackSec : releaseSec;
    const ctx = sharedAudioContext.ensureContext();

    // Part A2: Dynamic 1-4 kHz speech-intelligibility spectral carving on music bus
    sharedAudioContext.setSpeechCarving(ducked, this.prefs.clearVoiceMode ? -6.0 : -4.0, rampSec);

    if (ctx && this.duckGain && this.warmFilter) {
      const now = ctx.currentTime;
      const curGain = Math.max(0.0001, this.duckGain.gain.value || 1);
      const curve = generateEqualPowerCurve(curGain, targetGain, ducked ? 24 : 48);
      const targetFreq = ducked ? (this.prefs.clearVoiceMode ? 2200 : 3200) : 18000;
      const inDuckCurve = now < this.duckCurveEndAudioTime + 0.015;
      try {
        if (inDuckCurve) {
          // Safely bend an in-flight ducking ramp without overlapping a setValueCurveAtTime window
          this.duckGain.gain.setTargetAtTime(targetGain, now, Math.max(0.04, rampSec / 4));
        } else {
          this.duckGain.gain.cancelScheduledValues(now);
          this.duckGain.gain.setValueAtTime(curGain, now);
          this.duckGain.gain.setValueCurveAtTime(curve, now + 0.002, rampSec);
          this.duckCurveEndAudioTime = now + 0.002 + rampSec;
        }
        this.warmFilter.frequency.cancelScheduledValues(now);
        this.warmFilter.frequency.setValueAtTime(this.warmFilter.frequency.value, now);
        this.warmFilter.frequency.linearRampToValueAtTime(targetFreq, now + rampSec);
      } catch {
        try {
          this.duckGain.gain.setTargetAtTime(targetGain, now, Math.max(0.04, rampSec / 4));
        } catch {}
      }
    } else {
      this.applyChannelVolumes();
    }
  }

  /**
   * Optional soft pink-noise layer for Sleep mode (EXPERIMENTAL).
   * HARD SAFETY INVARIANTS:
   * 1. Strictly REFUSES to play unless an active timed fade (`sleepTimer.active && mode === 'minutes'`) is running!
   * 2. Hard-caps linear gain at `0.08` (~-22 dBFS) regardless of volume slider.
   */
  public static readonly PINK_NOISE_MAX_GAIN = 0.08;

  public isPinkNoisePlaying(): boolean {
    return Boolean(this.pinkNoiseSource);
  }

  private syncPinkNoiseLayer(): void {
    const hasActiveTimedFade =
      this.sleepTimer.active &&
      this.sleepTimer.mode === 'minutes' &&
      this.sleepTimer.totalMinutes > 0 &&
      (this.sleepTimer.remainingSec || 0) > 0;

    const shouldPlay =
      hasActiveTimedFade &&
      this.prefs.soundProfile === 'sleep' &&
      this.prefs.sleepPinkNoise &&
      this.isPlayingState() &&
      !this.prefs.voiceOnly;

    if (!shouldPlay) {
      this.stopPinkNoiseLayer();
      return;
    }

    if (this.pinkNoiseSource) return;
    const ctx = sharedAudioContext.ensureContext();
    if (!ctx || !this.sleepGain) return;

    try {
      const len = ctx.sampleRate * 4;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const out = buf.getChannelData(0);
      // Paul Kellet's pink-noise filter (-3 dB/octave natural rain/wind spectrum)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.025;
        b6 = white * 0.115926;
      }
      // Crossfade last 256 samples with first 256 samples for zero-click loop
      for (let i = 0; i < 256; i++) {
        const w = i / 256;
        out[len - 256 + i] = out[len - 256 + i] * (1 - w) + out[i] * w;
      }

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      // Soft warm lowpass (~1.05 kHz) so sleep masking noise feels like rain veil, not AM radio fizz
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(1050, ctx.currentTime);
      lpf.Q.setValueAtTime(0.55, ctx.currentTime);

      const gain = ctx.createGain();
      const now = ctx.currentTime;
      const cappedGain = Math.min(
        VrindopnishadMusicEngine.PINK_NOISE_MAX_GAIN,
        0.14 * perceptualSliderToGain(this.prefs.musicVolume)
      );
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(Math.max(0.005, cappedGain), now + 2.5);

      src.connect(lpf);
      lpf.connect(gain);
      gain.connect(this.sleepGain);
      src.start(now);

      this.pinkNoiseSource = src;
      this.pinkNoiseFilter = lpf;
      this.pinkNoiseGain = gain;
    } catch {}
  }

  private stopPinkNoiseLayer(immediate = false): void {
    const src = this.pinkNoiseSource;
    const filter = this.pinkNoiseFilter;
    const gain = this.pinkNoiseGain;
    // Clear references synchronously so `isPinkNoisePlaying()` is immediately false
    this.pinkNoiseSource = null;
    this.pinkNoiseFilter = null;
    this.pinkNoiseGain = null;
    if (!src && !gain) return;

    const disposeNow = () => {
      if (src) {
        try {
          src.stop();
          src.disconnect();
        } catch {}
      }
      if (filter) {
        try {
          filter.disconnect();
        } catch {}
      }
      if (gain) {
        try {
          gain.disconnect();
        } catch {}
      }
    };

    const ctx = sharedAudioContext.ensureContext();
    if (!immediate && ctx && gain && src) {
      rampGainSmoothly(gain.gain, ctx, 0, 0.065, 'linear');
      scheduleAudioClockCompletion(ctx, 0.08, disposeNow);
    } else {
      disposeNow();
    }
  }

  private hasLiveAudio(deck: ActiveDeckRuntime): boolean {
    return Boolean(deck.procedural || deck.bufferDeck || deck.audioEl || deck.gainChain);
  }

  /**
   * Moves an active or mid-crossfade deck into the click-free `retiringDecks` pool,
   * ramping its dedicated `retireGain` (`1 -> 0` over 45-120 ms) WITHOUT ever reading
   * an automating `deckGain.value` or disrupting an active `setValueCurveAtTime` curve.
   */
  private retireDeckSmoothly(deck: ActiveDeckRuntime, fadeSec = 0.08, immediate = false): void {
    if (!this.hasLiveAudio(deck) && !deck.track) {
      this.teardownDeck(deck);
      return;
    }

    const snapshot: ActiveDeckRuntime = { ...deck };
    Object.assign(deck, this.createEmptyDeck(deck.id));

    if (immediate || fadeSec <= 0) {
      this.teardownDeck(snapshot);
      return;
    }

    const ctx = sharedAudioContext.ensureContext();
    const entry: RetiringDeckRuntime = {
      deckSnapshot: snapshot,
      timerHandle: null,
      fallbackTimer: null,
    };
    this.retiringDecks.add(entry);

    const finalize = () => {
      if (!this.retiringDecks.has(entry)) return;
      this.retiringDecks.delete(entry);
      if (entry.fallbackTimer) {
        clearTimeout(entry.fallbackTimer);
        entry.fallbackTimer = null;
      }
      entry.timerHandle?.cancel();
      this.teardownDeck(entry.deckSnapshot);
    };

    if (ctx && snapshot.gainChain) {
      this.abruptCutsPrevented += 1;
      entry.timerHandle = scheduleDeckMicroRetire(ctx, snapshot.gainChain, fadeSec, finalize);
    } else if (snapshot.audioEl) {
      this.abruptCutsPrevented += 1;
      try {
        snapshot.audioEl.volume = 0;
      } catch {}
      entry.fallbackTimer = setTimeout(finalize, Math.round(fadeSec * 1000) + 30);
      (entry.fallbackTimer as unknown as { unref?: () => void })?.unref?.();
    } else {
      finalize();
    }
  }

  private flushRetiringDecksImmediate(): void {
    for (const entry of Array.from(this.retiringDecks)) {
      if (entry.fallbackTimer) clearTimeout(entry.fallbackTimer);
      entry.timerHandle?.cancel();
      this.teardownDeck(entry.deckSnapshot);
    }
    this.retiringDecks.clear();
  }

  private teardownDeck(deck: ActiveDeckRuntime): void {
    if (deck.procedural) {
      try {
        deck.procedural.stopImmediate();
      } catch {}
      deck.procedural = null;
    }
    if (deck.bufferDeck) {
      try {
        deck.bufferDeck.stopImmediate();
      } catch {}
      deck.bufferDeck = null;
    }
    deck.customMount = null;
    if (deck.audioEl) {
      try {
        deck.audioEl.pause();
        deck.audioEl.removeAttribute('src');
        deck.audioEl.load();
      } catch {}
      deck.audioEl = null;
    }
    if (deck.mediaSource) {
      try {
        deck.mediaSource.disconnect();
      } catch {}
      deck.mediaSource = null;
    }
    if (deck.gainChain) {
      disconnectDeckGainChain(deck.gainChain);
      deck.gainChain = null;
    }
    if (deck.objectUrl) {
      try {
        URL.revokeObjectURL(deck.objectUrl);
      } catch {}
      deck.objectUrl = null;
    }
    deck.track = null;
    deck.fallbackVolume = 0;
    deck.pausedOffsetSec = 0;
    deck.isGaplessBuffer = false;
  }

  /**
   * Builds a serene, continuous Indian classical acoustic synthesis deck using the
   * Adaptive Two-Clock Lookahead Scheduler (180 ms visible / 3.2 s hidden + Worker tick)
   * and `VoiceLifecycleTracker` so 2+ hours of playback maintains flat live node count.
   */
  private startProceduralDeck(
    ctx: AudioContext,
    preset: MusicSynthesisPreset,
    outputNode: AudioNode
  ): ProceduralDeckHandle {
    const now = ctx.currentTime;
    const deckGain = ctx.createGain();
    // Calibrate built-in ambient synthesizer headstage to match Focus Soundscapes (~ -18 LUFS output)
    deckGain.gain.setValueAtTime(2.6, now);

    const warmth = ctx.createBiquadFilter();
    warmth.type = 'lowpass';
    warmth.frequency.setValueAtTime(preset.warmthCutoffHz, now);
    warmth.Q.setValueAtTime(0.85, now);
    warmth.connect(deckGain);
    deckGain.connect(outputNode);

    const oscs: OscillatorNode[] = [];
    const nodes: AudioNode[] = [deckGain, warmth];

    // Scale base pitch cleanly by user's 432 Hz / 440 Hz tuning preference (no healing claims)
    // Keep drone cushion soft so melodic Raga phrases breathe musically above it (never constant-drone domination)
    const sa = preset.baseHz * (this.prefs.tuningHz / 440);
    // Gentle pure sine cloud cushion that swells & sighs rather than droning constantly like an engine
    const layers: Array<{ freq: number; type: OscillatorType; amp: number; lfoHz: number; depth: number }> = [
      { freq: sa, type: 'sine', amp: 0.095, lfoHz: 0.041, depth: 0.045 },
      { freq: sa * preset.droneRatio, type: 'sine', amp: 0.055, lfoHz: 0.057, depth: 0.028 },
      { freq: sa * 2.0, type: 'sine', amp: 0.06, lfoHz: 0.033, depth: 0.03 },
      { freq: sa * 2.0025, type: 'sine', amp: 0.038, lfoHz: 0.027, depth: 0.02 },
      { freq: sa * 0.5, type: 'sine', amp: 0.045, lfoHz: 0.019, depth: 0.022 },
    ];

    for (const l of layers) {
      const osc = ctx.createOscillator();
      osc.type = l.type;
      osc.frequency.setValueAtTime(l.freq, now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(l.amp, now);

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(l.lfoHz, now);

      const lfoDepth = ctx.createGain();
      lfoDepth.gain.setValueAtTime(l.depth, now);

      lfo.connect(lfoDepth);
      lfoDepth.connect(g.gain);
      osc.connect(g);
      g.connect(warmth);

      osc.start(now);
      lfo.start(now);
      oscs.push(osc, lfo);
      nodes.push(osc, lfo, g, lfoDepth);
    }

    // Musical Raga Alap contour (Call -> Lift -> Nyas Rest -> Rest) instead of static uniform 5s scale step
    const baseIntervalSec = Math.max(1.8, Math.min(2.8, preset.phraseIntervalSec * 0.52));
    const CONTOUR_PATTERNS = [
      [0, 2, 3, -1, 4, 2, 1, 0], // Sa -> Ga -> Ma/Pa (breath) -> Dha -> Ga -> Re -> Sa
      [2, 3, 4, 5, -1, 4, 3, 2], // Rise to peak (breath) -> settle to Vadi
      [0, 1, 2, 0, -1, 3, 2, 0], // Classic Pakad motif
    ];
    let nextPhraseTime = now + 0.55;
    let phraseIdx = 0;
    let prevHz = sa * 2;
    let disposed = false;
    const tracker = new VoiceLifecycleTracker('musicEngine');

    const schedulePhraseAt = (t: number) => {
      if (disposed || ctx.state !== 'running') return;
      const pattern = CONTOUR_PATTERNS[Math.floor(phraseIdx / 8) % CONTOUR_PATTERNS.length];
      const deg = pattern[phraseIdx % pattern.length];
      phraseIdx += 1;
      if (deg < 0) return; // Intentional Viram breath!

      const semi = preset.semitones[deg % preset.semitones.length] ?? 0;
      const oct = deg >= preset.semitones.length ? 2 : 1;
      const noteHz = sa * 2 * oct * Math.pow(2, semi / 12);

      const flute = ctx.createOscillator();
      flute.type = 'sine';
      const entryHz = Math.max(noteHz * 0.72, Math.min(noteHz * 1.4, prevHz));
      flute.frequency.setValueAtTime(entryHz, t);
      flute.frequency.exponentialRampToValueAtTime(noteHz, t + 0.16);
      prevHz = noteHz;

      const overtone = ctx.createOscillator();
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(entryHz * 2, t);
      overtone.frequency.exponentialRampToValueAtTime(noteHz * 2, t + 0.16);

      const overGain = ctx.createGain();
      overGain.gain.setValueAtTime(0.08, t);

      const env = ctx.createGain();
      const isHold = deg === 0 || (phraseIdx % 4 === 0);
      const sustainDur = isHold ? baseIntervalSec * 1.55 : baseIntervalSec * 0.95;
      const sustainEnd = t + sustainDur;
      const leadAmp = Math.min(0.32, Math.max(0.22, preset.shimmerLevel * 1.9));
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(leadAmp, t + 0.24);
      env.gain.exponentialRampToValueAtTime(0.0001, sustainEnd);

      flute.connect(env);
      overtone.connect(overGain);
      overGain.connect(env);
      env.connect(warmth);

      const voiceNodes: AudioNode[] = [flute, overtone, overGain, env];
      const release = tracker.register({ sources: [flute, overtone], nodes: voiceNodes });
      let cleaned = false;
      const cleanupVoice = () => {
        if (cleaned) return;
        cleaned = true;
        release();
        for (const n of voiceNodes) {
          try {
            n.disconnect();
          } catch {}
        }
      };

      const stopAt = sustainEnd + 0.05;
      flute.onended = cleanupVoice;
      flute.start(t);
      overtone.start(t);
      flute.stop(stopAt);
      overtone.stop(stopAt);

      const fallbackMs = Math.max(200, Math.round((stopAt - ctx.currentTime) * 1000) + 120);
      const gcTimer = setTimeout(cleanupVoice, fallbackMs);
      (gcTimer as unknown as { unref?: () => void })?.unref?.();
    };

    const scheduler = startAdaptiveLookaheadScheduler(ctx, (horizonSec) => {
      if (disposed || ctx.state !== 'running') return;
      const nowSec = ctx.currentTime;
      if (nextPhraseTime < nowSec - 0.035) {
        const missed = Math.max(1, Math.ceil((nowSec + 0.04 - nextPhraseTime) / baseIntervalSec));
        phraseIdx += missed;
        nextPhraseTime += missed * baseIntervalSec;
      }
      while (nextPhraseTime < horizonSec) {
        schedulePhraseAt(nextPhraseTime);
        nextPhraseTime += baseIntervalSec;
      }
    });

    return {
      gainNode: deckGain,
      stepSchedulerNow: () => scheduler.pumpNow(),
      getDiagnostics: () => {
        const s = tracker.getStats();
        return {
          activeTransientNodes: s.liveNodes,
          scheduledNotes: s.scheduledVoices,
          createdNodes: s.createdNodes,
          disconnectedNodes: s.disconnectedNodes,
          peakLiveNodes: s.peakLiveNodes,
        };
      },
      stopImmediate: () => {
        disposed = true;
        scheduler.stop();
        tracker.stopAndDisposeAll();
        for (const o of oscs) {
          try {
            o.stop();
          } catch {}
        }
        for (const n of nodes) {
          try {
            n.disconnect();
          } catch {}
        }
      },
    };
  }

  private cancelCrossfadeTimers(): void {
    if (this.crossfadeCompletion) {
      this.crossfadeCompletion.cancel();
      this.crossfadeCompletion = null;
    }
    if (this.fallbackCrossfadeTimer) {
      clearInterval(this.fallbackCrossfadeTimer);
      this.fallbackCrossfadeTimer = null;
    }
  }

  private stopClock(): void {
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
    this.lastEmittedSecond = -1;
  }

  private startClock(): void {
    this.stopClock();
    this.clockTimer = setInterval(() => {
      const deck = this.getActiveDeck();
      if (!this.isPlayingState() || !deck.track) {
        this.stopClock();
        return;
      }

      if (deck.audioEl) {
        this.currentTime = Number.isFinite(deck.audioEl.currentTime) ? deck.audioEl.currentTime : this.currentTime;
        this.duration =
          Number.isFinite(deck.audioEl.duration) && deck.audioEl.duration > 0
            ? deck.audioEl.duration
            : deck.track.durationSec;

        // Overlap pre-end crossfade for long loopable recorded tracks (> 45s)
        const cfSec = Math.min(this.prefs.crossfadeSec, Math.max(0.5, this.duration * 0.25));
        if (
          deck.track.loopable &&
          this.prefs.loopMode === 'track' &&
          this.duration > 45 &&
          cfSec >= 0.5 &&
          this.duration - this.currentTime <= cfSec &&
          this.state !== 'CROSSFADING'
        ) {
          void this.playTrack(deck.track.id, { userInitiated: false, forceRestart: true });
          return;
        }
      } else {
        const elapsed = (Date.now() - deck.startEpochMs) / 1000 + deck.pausedOffsetSec;
        const dur = deck.track.durationSec || 480;
        this.duration = dur;
        this.currentTime = deck.track.loopable ? elapsed % dur : Math.min(dur, elapsed);
        if (!deck.track.loopable && elapsed >= dur) {
          this.handleTrackCompleted();
          return;
        }
      }

      this.tickSleepTimer();

      // Throttle full React snapshot emission to 1 Hz — and silence background emissions when tab is hidden
      const isTabHidden = typeof document !== 'undefined' && document.hidden;
      const wholeSec = Math.floor(this.currentTime);
      if (!isTabHidden && wholeSec !== this.lastEmittedSecond) {
        this.lastEmittedSecond = wholeSec;
        this.emit();
      }
    }, 500);
    (this.clockTimer as unknown as { unref?: () => void })?.unref?.();
  }

  private cancelScheduledSleepFade(): void {
    this.sleepFadeToken += 1;
    if (this.sleepTimerFadeCompletion) {
      this.sleepTimerFadeCompletion.cancel();
      this.sleepTimerFadeCompletion = null;
    }
    const ctx = sharedAudioContext.ensureContext();
    if (ctx && this.sleepGain) {
      try {
        this.sleepGain.gain.cancelScheduledValues(ctx.currentTime);
      } catch {}
    }
  }

  /**
   * Schedules an end-of-session equal-power fade to exact `0` directly on `AudioContext.currentTime`
   * + silent ConstantSourceNode completion so background-throttled tabs still fade cleanly and pause.
   */
  private scheduleAudioClockSleepFade(remainingMs: number, fadeSec: number): void {
    this.cancelScheduledSleepFade();
    const fadeTok = this.sleepFadeToken;
    const ctx = sharedAudioContext.ensureContext();
    if (!ctx || !this.sleepGain || remainingMs <= 0) return;

    const remSec = Math.max(0.08, remainingMs / 1000);
    const isLongSleepFade = this.prefs.soundProfile === 'sleep' && this.sleepTimer.totalMinutes >= 20;
    const clampedFadeSec = isLongSleepFade
      ? remSec * 0.75
      : Math.max(8, Math.min(20, fadeSec));
    const effectiveFadeSec = Math.min(remSec - 0.01, Math.max(0.05, clampedFadeSec));
    const now = ctx.currentTime;
    const startFadeAt = now + Math.max(0.004, remSec - effectiveFadeSec);
    const actualFadeDur = Math.max(0.05, now + remSec - startFadeAt);

    try {
      const p = this.sleepGain.gain;
      const anchorVal = Number.isFinite(this.sleepFadeMultiplier) ? Math.max(0, Math.min(1, this.sleepFadeMultiplier)) : 1;
      p.cancelScheduledValues(now);
      p.setValueAtTime(anchorVal, now);
      if (startFadeAt > now + 0.004) {
        p.setValueAtTime(anchorVal, startFadeAt);
      }
      const curve = buildEqualPowerFadeOutCurve(65);
      p.setValueCurveAtTime(curve, startFadeAt, actualFadeDur);
    } catch {
      // Fallback handled in tickSleepTimer if setValueCurveAtTime unsupported
    }

    this.sleepTimerFadeCompletion = scheduleAudioClockCompletion(ctx, remSec, () => {
      if (fadeTok !== this.sleepFadeToken) return;
      this.sleepTimerFadeCompletion = null;
      this.sleepTimer = { ...DEFAULT_SLEEP_TIMER, fadeSec };
      this.sleepFadeMultiplier = 0;
      this.applySleepFadeMultiplier(0);
      this.stopPinkNoiseLayer();
      this.pause({ softFadeSec: 0.05 });
    });
  }

  private tickSleepTimer(): void {
    if (!this.sleepTimer.active || this.sleepTimer.mode !== 'minutes' || this.sleepTimer.paused || !this.sleepTimer.endsAt) return;
    const remainingMs = Math.max(0, this.sleepTimer.endsAt - Date.now());
    const remainingSec = Math.ceil(remainingMs / 1000);

    // Sleep mode uses a gradual 20-40 minute fade-out (experimental slow wind-down)
    // Regular focus/sleep timers use configured 8-20s audio-clock fade (default 12s)
    const totalMs = Math.max(10_000, (this.sleepTimer.totalMinutes || 1) * 60 * 1000);
    const isLongSleepFade = this.prefs.soundProfile === 'sleep' && this.sleepTimer.totalMinutes >= 20;
    const configuredFadeMs = Math.max(8, Math.min(20, this.sleepTimer.fadeSec ?? 12)) * 1000;
    const fadeWindowMs = isLongSleepFade ? totalMs * 0.75 : configuredFadeMs;

    if (remainingMs <= fadeWindowMs && remainingMs > 0) {
      if (!this.sleepTimerFadeCompletion) {
        const ratio = remainingMs / fadeWindowMs;
        this.sleepFadeMultiplier = Math.max(0, Math.pow(ratio, isLongSleepFade ? 1.8 : 2.0));
        this.applySleepFadeMultiplier(this.sleepFadeMultiplier);
      }
      if (isLongSleepFade && this.warmFilter && sharedAudioContext.ensureContext()) {
        const cutoff = Math.max(320, 4200 * (remainingMs / fadeWindowMs));
        try {
          this.warmFilter.frequency.setTargetAtTime(cutoff, sharedAudioContext.ensureContext()!.currentTime, 0.5);
        } catch {}
      }
      this.sleepTimer = { ...this.sleepTimer, remainingSec, remainingMs, fadingOut: true };
    } else if (remainingMs === 0) {
      // Phase 1f FIX: keep `sleepGain` at EXACT 0 until the active deck finishes pausing!
      // (Previously resetting `sleepGain` back to 1.0 before `pause()` caused a +31.7 dB surge pop!)
      this.cancelScheduledSleepFade();
      this.sleepTimer = { ...DEFAULT_SLEEP_TIMER, fadeSec: this.sleepTimer.fadeSec };
      this.sleepFadeMultiplier = 0;
      this.applySleepFadeMultiplier(0);
      this.stopPinkNoiseLayer();
      this.pause({ softFadeSec: 0.08 });
    } else {
      this.sleepTimer = { ...this.sleepTimer, remainingSec, remainingMs, fadingOut: false };
    }
  }

  private applySleepFadeMultiplier(mult: number): void {
    const ctx = sharedAudioContext.ensureContext();
    if (ctx && this.sleepGain) {
      try {
        this.sleepGain.gain.setTargetAtTime(mult, ctx.currentTime, 0.08);
      } catch {
        this.sleepGain.gain.value = mult;
      }
    } else {
      this.applyChannelVolumes();
    }
  }

  private checkIdleAutoPause(): void {
    const idleMin = this.prefs.idlePauseMinutes;
    if (!idleMin || idleMin <= 0) return;
    if (!this.isPlayingState() || this.sleepTimer.active) return;

    // Never auto-pause while Narration is playing
    if (getAudioEngineSnapshot().isPlaying) return;

    const inactiveMs = Date.now() - this.lastUserActivityMs;
    if (inactiveMs >= idleMin * 60 * 1000) {
      this.pause({ softFadeSec: 2.0 });
    }
  }

  /**
   * Plays a licensed published track with smooth equal-power crossfade from the active deck.
   */
  public async playTrack(
    trackId: string,
    options?: {
      playlistId?: string | null;
      queueIds?: string[];
      userInitiated?: boolean;
      seekSec?: number;
      forceRestart?: boolean;
      listeningSession?: boolean;
    }
  ): Promise<boolean> {
    this.init();
    const userGestureNow = options?.userInitiated !== false;
    if (userGestureNow) {
      // Synchronously unlock Web Audio & iOS audioSession BEFORE any async `await`
      unlockWebAudioOnGesture();
    }

    let track = this.getTrackById(trackId);
    if (!track) {
      this.state = 'ERROR';
      this.errorMessage = 'चयनित संगीत ट्रैक उपलब्ध नहीं है।';
      this.emit();
      return false;
    }

    // Strict Copyright, Gapless Codec & AI-Vocal Guard
    const licenseCheck = validateTrackLicense(track);
    const publishCheck = validateTrackForPublish(track);
    if (!licenseCheck.valid || !publishCheck.valid) {
      this.state = 'ERROR';
      this.errorMessage = publishCheck.errors[0] || 'इस ट्रैक का लाइसेंस विवरण अधूरा है।';
      this.emit();
      return false;
    }

    const isAlbumListeningIntent = Boolean(
      options?.listeningSession !== false &&
        (options?.listeningSession === true ||
          (userGestureNow && (this.lastContentContext?.surface === 'music' || track.collectionCategory === 'album')))
    );
    if (isAlbumListeningIntent) {
      this.explicitListeningTrackId = track.id;
      if (track.hasLyrics && getAudioEngineSnapshot().isPlaying) {
        pauseAudioNow();
      }
    } else if (options?.listeningSession === false || track.collectionCategory !== 'album') {
      this.explicitListeningTrackId = null;
    }

    // Part A1 Reading Mode Science Gate: NEVER allow lyrics, rhythmic pulse, high arousal,
    // low predictability, or Devotional Uplift tracks during silent reading.
    if (!isAlbumListeningIntent && this.isInReadingMode()) {
      const readingCheck = isTrackEligibleForReadingMode(track);
      if (!readingCheck.eligible) {
        const safeFallback = this.pickReadingSafeFallbackTrack();
        if (!safeFallback) {
          this.errorMessage = 'पठन मोड में केवल शांत, बिना बोल वाला वाद्य संगीत अनुमत है।';
          this.emit();
          return false;
        }
        track = safeFallback;
      }
    }

    const activeDeck = this.getActiveDeck();
    if (
      !options?.forceRestart &&
      activeDeck.track?.id === track.id &&
      this.isPlayingState() &&
      typeof options?.seekSec !== 'number'
    ) {
      return true;
    }

    const token = ++this.transitionToken;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.errorMessage = null;
    this.retryAttempt = 0;
    this.sleepFadeMultiplier = 1;
    this.applySleepFadeMultiplier(1);

    if (options?.userInitiated !== false) {
      this.userLockedTrack = true;
      this.suggestedResolution = null;
      this.isSilentContext = false;
      if (!this.prefs.musicEnabled || this.prefs.voiceOnly) {
        this.prefs = { ...this.prefs, musicEnabled: true, voiceOnly: false };
        this.applyChannelVolumes();
        void updateMusicPreferences({ musicEnabled: true, voiceOnly: false });
      }
    }

    if (options?.playlistId !== undefined) {
      this.activePlaylistId = options.playlistId;
    }
    if (options?.queueIds && options.queueIds.length > 0) {
      this.queueTrackIds = [...options.queueIds];
    } else if (!this.queueTrackIds.includes(track.id)) {
      this.queueTrackIds = [track.id, ...this.catalog.tracks.filter((t) => t.id !== track.id).map((t) => t.id)];
    }

    // Resume/verify shared Web Audio context (already primed synchronously on userInitiated)
    if (!userGestureNow) {
      sharedAudioContext.unlockSync();
    }
    await sharedAudioContext.unlock();
    if (token !== this.transitionToken) return false;
    const hasWebAudio = this.ensureWebAudioBus();

    const prevDeck = this.getActiveDeck();
    const nextDeck = this.getInactiveDeck();
    // Click-free retirement: if `nextDeck` is STILL audibly fading out from an earlier switch,
    // ramp it smoothly into `retiringDecks` instead of hard-cutting its oscillators/buffer!
    this.retireDeckSmoothly(nextDeck, 0.065);

    const source = selectTrackAudioSource(track, this.prefs);
    this.activeBitrateKbps = source.kbps;
    this.isOfflineTrack = isTrackOfflineSync(track.id);

    const ctx = sharedAudioContext.ensureContext();
    const targetLufs = track.collectionCategory === 'album' && !this.isDucked ? -14.5 : -18;
    const lufsTrim = computeLufsTrimGain(track.loudnessLufs, targetLufs);
    const isInstantLocal =
      !source.url ||
      (track.loopable &&
        track.durationSec > 0 &&
        track.durationSec <= 45 &&
        Boolean(decodeBufferCache.getCached(source.url)));

    // Skip transient LOADING state for instant 0 KB procedural / already-decoded buffer tracks
    if (!isInstantLocal) {
      this.state = 'LOADING';
      this.emit();
    }

    let nextGainChain: DeckGainChain | null = null;
    let localMediaSrc: MediaElementAudioSourceNode | null = null;
    let localAudioEl: HTMLAudioElement | null = null;
    let localObjectUrl: string | null = null;

    const cleanupLocalOnAbort = () => {
      try {
        localAudioEl?.pause();
        localAudioEl?.removeAttribute('src');
        localAudioEl?.load();
      } catch {}
      try {
        localMediaSrc?.disconnect();
      } catch {}
      disconnectDeckGainChain(nextGainChain);
      nextGainChain = null;
      if (localObjectUrl) {
        try {
          URL.revokeObjectURL(localObjectUrl);
        } catch {}
      }
    };

    try {
      let decodedBuffer: AudioBuffer | null = null;
      let resolvedUrl: string | null = source.url;

      if (source.url) {
        const cachedBlobUrl = await resolveCachedOfflineAudioUrl(source.url);
        if (token !== this.transitionToken) {
          if (cachedBlobUrl) URL.revokeObjectURL(cachedBlobUrl);
          return false;
        }
        if (cachedBlobUrl) {
          resolvedUrl = cachedBlobUrl;
          localObjectUrl = cachedBlobUrl;
          this.isOfflineTrack = true;
        }

        // Pre-decode gapless AudioBuffer via byte-budgeted cache BEFORE wiring deck gain chain
        if (track.loopable && track.durationSec > 0 && track.durationSec <= 45 && hasWebAudio && ctx && resolvedUrl) {
          decodedBuffer = await decodeBufferCache.getOrDecode(ctx, resolvedUrl);
          if (token !== this.transitionToken) {
            cleanupLocalOnAbort();
            return false;
          }
          if (!decodedBuffer) {
            throw new Error('Failed to fetch or decode gapless ambient audio buffer');
          }
        }
      }

      if (hasWebAudio && ctx && this.channelGain) {
        nextGainChain = createDeckGainChain(ctx, this.channelGain, lufsTrim, 0);
      }

      if (decodedBuffer && hasWebAudio && ctx && nextGainChain) {
        const startOffset = Math.max(0, options?.seekSec || 0) % Math.max(0.1, decodedBuffer.duration);
        nextDeck.bufferDeck = startPingPongGaplessBufferDeck(ctx, decodedBuffer, nextGainChain.deckGain, {
          startOffsetSec: startOffset,
          loopStartSec: track.loopStartSec,
          loopEndSec: track.loopEndSec,
          overlapSec: 0.035,
        });
        nextDeck.isGaplessBuffer = true;
        nextDeck.objectUrl = localObjectUrl;
        nextDeck.startEpochMs = Date.now();
        nextDeck.pausedOffsetSec = startOffset;
      } else if (resolvedUrl) {
        const audioEl = new Audio();
        audioEl.crossOrigin = 'anonymous';
        audioEl.preload = 'auto';
        try {
          audioEl.setAttribute('playsinline', 'true');
          audioEl.setAttribute('webkit-playsinline', 'true');
        } catch {}
        audioEl.src = resolvedUrl;
        localAudioEl = audioEl;
        if (typeof options?.seekSec === 'number' && options.seekSec > 0) {
          audioEl.currentTime = options.seekSec;
        }

        audioEl.addEventListener('loadedmetadata', () => {
          if (this.getActiveDeck() === nextDeck && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
            this.duration = audioEl.duration;
            this.syncMediaSession();
            this.emit();
          }
        });
        audioEl.addEventListener('waiting', () => {
          if (this.getActiveDeck() === nextDeck && this.isPlayingState()) {
            this.state = 'BUFFERING';
            this.emit();
          }
        });
        audioEl.addEventListener('playing', () => {
          if (this.getActiveDeck() === nextDeck && this.state === 'BUFFERING') {
            this.state = 'PLAYING';
            this.emit();
          }
        });
        audioEl.addEventListener('ended', () => {
          if (this.getActiveDeck() === nextDeck) {
            this.handleTrackCompleted();
          }
        });
        audioEl.addEventListener('error', () => {
          if (this.getActiveDeck() === nextDeck) {
            this.scheduleRetry(track.id);
          }
        });

        if (hasWebAudio && ctx && nextGainChain && !isSafariWebKit()) {
          try {
            const mediaSrc = ctx.createMediaElementSource(audioEl);
            mediaSrc.connect(nextGainChain.deckGain);
            localMediaSrc = mediaSrc;
          } catch {}
        }

        nextDeck.audioEl = audioEl;
        nextDeck.mediaSource = localMediaSrc;
        nextDeck.objectUrl = localObjectUrl;
        if (!localMediaSrc) {
          nextDeck.fallbackVolume = 1;
          this.applyChannelVolumes();
        }
        await audioEl.play();
        if (token !== this.transitionToken) {
          cleanupLocalOnAbort();
          return false;
        }
      } else if (track.synthesisPreset && hasWebAudio && ctx && nextGainChain) {
        if (
          track.synthesisPreset.kind.startsWith('ensemble-') ||
          track.synthesisPreset.kind === 'kirtan-pulse'
        ) {
          const { mountRealEnsembleDeck } = await import('./realEnsembleEngine');
          if (token !== this.transitionToken) {
            cleanupLocalOnAbort();
            return false;
          }
          nextDeck.procedural = mountRealEnsembleDeck(
            ctx,
            nextGainChain.deckGain,
            track.synthesisPreset,
            this.prefs.tuningHz,
            track.tempoBpm || 76
          );
        } else {
          nextDeck.procedural = this.startProceduralDeck(ctx, track.synthesisPreset, nextGainChain.deckGain);
        }
        nextDeck.startEpochMs = Date.now();
        nextDeck.pausedOffsetSec = options?.seekSec || 0;
        this.isOfflineTrack = true;
      } else {
        throw new Error('No playable audio source or Web Audio support available');
      }

      nextDeck.track = track;
      nextDeck.gainChain = nextGainChain;

      // Telemetry for previous track listen duration
      if (prevDeck.track && this.playSessionStartMs > 0) {
        const listenedSec = Math.round((Date.now() - this.playSessionStartMs) / 1000);
        if (listenedSec >= 3) {
          recordMusicEvent({
            eventType: options?.userInitiated ? 'skip' : 'listen',
            trackId: prevDeck.track.id,
            playlistId: this.activePlaylistId,
            mode: getAudioEngineSnapshot().isPlaying ? 'listening' : 'reading',
            listenSec: listenedSec,
          });
        }
      }

      const hadPrevPlaying = Boolean(prevDeck.track && this.hasLiveAudio(prevDeck));
      const cfSec = hadPrevPlaying
        ? Math.max(0.25, Math.min(8, this.prefs.crossfadeSec))
        : Math.min(1.2, Math.max(0.35, this.prefs.crossfadeSec * 0.4));

      this.activeDeckId = nextDeck.id;
      this.currentTime = options?.seekSec || 0;
      this.duration = track.durationSec;
      this.state = hadPrevPlaying ? 'CROSSFADING' : 'PLAYING';
      this.playSessionStartMs = Date.now();
      this.lastUserActivityMs = Date.now();
      this.autoplayBlocked = false;
      this.totalTransitions += 1;

      this.runEqualPowerCrossfade(prevDeck, nextDeck, cfSec, token);
      this.startClock();
      this.syncMediaSession();
      this.preloadNextTrack();
      this.emit();

      void recordRecentTrack(track.id, this.activePlaylistId);
      recordMusicEvent({
        eventType: 'play',
        trackId: track.id,
        playlistId: this.activePlaylistId,
        mode: getAudioEngineSnapshot().isPlaying ? 'listening' : 'reading',
      });
      return true;
    } catch (err) {
      cleanupLocalOnAbort();
      if (token !== this.transitionToken) return false;
      this.teardownDeck(nextDeck);
      const isAutoplayBlock = err instanceof Error && /notallowed|gesture|autoplay/i.test(`${err.name} ${err.message}`);
      if (isAutoplayBlock) {
        this.autoplayBlocked = true;
        this.errorMessage = null;
        this.state = 'PAUSED';
        this.emit();
        return false;
      }
      if (source.url && this.retryAttempt < 3) {
        this.scheduleRetry(track.id);
      } else {
        this.autoplayBlocked = false;
        this.state = 'ERROR';
        this.errorMessage = 'संगीत लोड नहीं हो सका। नेटवर्क जाँचकर पुनः प्रयास करें।';
        this.emit();
      }
      return false;
    }
  }

  /**
   * Mounts a custom procedural/generative deck directly into the unified dual-gain A/B crossfade engine.
   */
  public async playCustomProceduralDeck(
    metaTrack: MusicTrack,
    mount: (ctx: AudioContext, outputNode: AudioNode) => ProceduralDeckHandle,
    options?: { crossfadeSec?: number; userInitiated?: boolean }
  ): Promise<boolean> {
    this.init();
    if (options?.userInitiated !== false) {
      unlockWebAudioOnGesture();
    }
    const token = ++this.transitionToken;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.errorMessage = null;
    this.retryAttempt = 0;
    this.sleepFadeMultiplier = 1;
    this.applySleepFadeMultiplier(1);

    if (options?.userInitiated !== false) {
      this.userLockedTrack = true;
      this.suggestedResolution = null;
      this.isSilentContext = false;
      if (!this.prefs.musicEnabled || this.prefs.voiceOnly) {
        this.prefs = { ...this.prefs, musicEnabled: true, voiceOnly: false };
        this.applyChannelVolumes();
        void updateMusicPreferences({ musicEnabled: true, voiceOnly: false });
      }
    }

    await sharedAudioContext.unlock();
    if (token !== this.transitionToken) return false;

    const hasWebAudio = this.ensureWebAudioBus();
    const ctx = sharedAudioContext.ensureContext();
    if (!hasWebAudio || !ctx || !this.channelGain) {
      this.state = 'ERROR';
      this.errorMessage = 'Web Audio unavailable in this browser.';
      this.emit();
      return false;
    }
    if (ctx.state === 'suspended' && options?.userInitiated === false) {
      this.autoplayBlocked = true;
      this.errorMessage = null;
      this.state = 'PAUSED';
      this.emit();
      return false;
    }
    this.autoplayBlocked = false;

    const prevDeck = this.getActiveDeck();
    const nextDeck = this.getInactiveDeck();
    this.retireDeckSmoothly(nextDeck, 0.08);

    const lufsTrim = computeLufsTrimGain(metaTrack.loudnessLufs, -18);
    const nextGainChain = createDeckGainChain(ctx, this.channelGain, lufsTrim, 0);

    try {
      const handle = mount(ctx, nextGainChain.deckGain);
      if (token !== this.transitionToken) {
        handle.stopImmediate();
        disconnectDeckGainChain(nextGainChain);
        return false;
      }

      nextDeck.track = metaTrack;
      nextDeck.procedural = handle;
      nextDeck.customMount = mount;
      nextDeck.gainChain = nextGainChain;
      nextDeck.startEpochMs = Date.now();
      nextDeck.pausedOffsetSec = 0;
      this.isOfflineTrack = true;
      this.activeBitrateKbps = null;

      const hadPrevPlaying = Boolean(prevDeck.track && this.hasLiveAudio(prevDeck));
      const desiredCf =
        typeof options?.crossfadeSec === 'number' && Number.isFinite(options.crossfadeSec)
          ? options.crossfadeSec
          : this.prefs.crossfadeSec;
      const cfSec = hadPrevPlaying ? Math.max(0.4, Math.min(8, desiredCf)) : Math.min(1.6, Math.max(0.5, desiredCf * 0.5));

      this.activeDeckId = nextDeck.id;
      this.currentTime = 0;
      this.duration = metaTrack.durationSec || 3600;
      this.state = hadPrevPlaying ? 'CROSSFADING' : 'PLAYING';
      this.playSessionStartMs = Date.now();
      this.lastUserActivityMs = Date.now();
      this.autoplayBlocked = false;
      this.totalTransitions += 1;

      this.runEqualPowerCrossfade(prevDeck, nextDeck, cfSec, token);
      this.startClock();
      this.syncMediaSession();
      this.emit();
      return true;
    } catch {
      disconnectDeckGainChain(nextGainChain);
      if (token === this.transitionToken) {
        this.state = 'ERROR';
        this.errorMessage = 'फोकस साउंडस्केप प्रारंभ नहीं हो सका।';
        this.emit();
      }
      return false;
    }
  }

  /**
   * Hardware audio-clock dual-gain-in-series equal-power crossfade via `crossfadeScheduler.ts`.
   * Zero `requestAnimationFrame`, zero reading of mid-curve `AudioParam.value`, exact `0` fade-out,
   * and silent `ConstantSourceNode` `onended` completion with `visibilitychange` reconciliation.
   */
  private runEqualPowerCrossfade(
    outDeck: ActiveDeckRuntime,
    inDeck: ActiveDeckRuntime,
    durationSec: number,
    token: number
  ): void {
    this.cancelCrossfadeTimers();
    const ctx = sharedAudioContext.ensureContext();
    const safeDurSec = Math.max(0.12, Math.min(8, durationSec));
    const durationMs = Math.round(safeDurSec * 1000);

    if (ctx && inDeck.gainChain) {
      this.crossfadeCompletion = scheduleDualGainCrossfade(
        ctx,
        inDeck.gainChain,
        outDeck.track ? outDeck.gainChain : null,
        safeDurSec,
        () => {
          this.crossfadeCompletion = null;
          if (token !== this.transitionToken) return;
          if (outDeck.track || this.hasLiveAudio(outDeck)) {
            this.teardownDeck(outDeck);
          }
          if (this.state === 'CROSSFADING') {
            this.state = 'PLAYING';
            this.emit();
          }
        }
      );
      return;
    }

    // Fallback crossfade when Web Audio API is unavailable (plain HTMLAudioElement)
    const startMs = Date.now();
    this.fallbackCrossfadeTimer = setInterval(() => {
      if (token !== this.transitionToken) {
        this.cancelCrossfadeTimers();
        return;
      }
      const progress = Math.min(1, (Date.now() - startMs) / durationMs);
      const { outGain, inGain } = computeEqualPowerCrossfade(progress);
      inDeck.fallbackVolume = inGain;
      if (outDeck.track) outDeck.fallbackVolume = outGain;
      this.applyChannelVolumes();

      if (progress >= 1) {
        this.cancelCrossfadeTimers();
        if (outDeck.track) this.teardownDeck(outDeck);
        if (this.state === 'CROSSFADING') {
          this.state = 'PLAYING';
          this.emit();
        }
      }
    }, 40);
    (this.fallbackCrossfadeTimer as unknown as { unref?: () => void })?.unref?.();
  }

  private scheduleRetry(trackId: string): void {
    if (this.retryAttempt >= 3) {
      this.state = 'ERROR';
      this.errorMessage = 'नेटवर्क बाधित है — पुनः प्रयास करने के लिए Play दबाएँ।';
      this.emit();
      return;
    }
    this.retryAttempt += 1;
    const delayMs = this.retryAttempt === 1 ? 1000 : this.retryAttempt === 2 ? 2500 : 5000;
    this.state = 'RETRYING';
    this.errorMessage = `पुनः जुड़ने का प्रयास (${this.retryAttempt}/3)...`;
    this.emit();

    if (this.retryTimer) clearTimeout(this.retryTimer);
    const token = this.transitionToken;
    this.retryTimer = setTimeout(() => {
      if (token !== this.transitionToken) return;
      void this.playTrack(trackId, { userInitiated: false, forceRestart: true });
    }, delayMs);
  }

  private preloadNextTrack(): void {
    if (this.prefs.dataSaver || typeof document === 'undefined') return;
    const nextId = this.getNextTrackId();
    if (!nextId) return;
    const nextTrack = this.getTrackById(nextId);
    if (!nextTrack) return;
    const src = selectTrackAudioSource(nextTrack, this.prefs);
    if (!src.url || src.url === this.preloadedNextUrl) return;
    this.preloadedNextUrl = src.url;

    // Warm ONLY the single most likely next track within the device byte budget
    if (nextTrack.loopable && nextTrack.durationSec > 0 && nextTrack.durationSec <= 45) {
      decodeBufferCache.prefetchNextOnly(sharedAudioContext.ensureContext(), src.url);
    }

    try {
      if (!this.preloadEl) {
        this.preloadEl = new Audio();
        this.preloadEl.preload = 'metadata';
      }
      this.preloadEl.src = src.url;
    } catch {}
  }

  private handleTrackCompleted(): void {
    const active = this.getActiveDeck();
    if (active.track) {
      recordMusicEvent({
        eventType: 'complete',
        trackId: active.track.id,
        playlistId: this.activePlaylistId,
        mode: getAudioEngineSnapshot().isPlaying ? 'listening' : 'reading',
        listenSec: Math.round(this.duration || active.track.durationSec),
      });
    }

    if (this.sleepTimer.active && this.sleepTimer.mode === 'end-of-track') {
      this.sleepTimer = { ...DEFAULT_SLEEP_TIMER };
      this.pause({ softFadeSec: 0.4 });
      return;
    }

    if (this.prefs.loopMode === 'track' && active.track) {
      void this.playTrack(active.track.id, {
        userInitiated: false,
        forceRestart: true,
        listeningSession: this.explicitListeningTrackId !== null,
      });
      return;
    }

    const nextId = this.getNextTrackId();
    if (nextId) {
      void this.playTrack(nextId, {
        userInitiated: false,
        listeningSession: this.explicitListeningTrackId !== null,
      });
    } else {
      this.stop();
    }
  }

  private getNextTrackId(): string | null {
    if (this.queueTrackIds.length === 0) return null;
    const curId = this.getActiveDeck().track?.id;
    const idx = curId ? this.queueTrackIds.indexOf(curId) : -1;
    return this.queueTrackIds[(idx + 1) % this.queueTrackIds.length] || null;
  }

  private getPrevTrackId(): string | null {
    if (this.queueTrackIds.length === 0) return null;
    const curId = this.getActiveDeck().track?.id;
    const idx = curId ? this.queueTrackIds.indexOf(curId) : 0;
    return this.queueTrackIds[(idx - 1 + this.queueTrackIds.length) % this.queueTrackIds.length] || null;
  }

  public pause(options?: { softFadeSec?: number }): void {
    const active = this.getActiveDeck();
    if (!active.track || this.state === 'PAUSED' || this.state === 'STOPPED' || this.state === 'IDLE') return;

    const token = ++this.transitionToken;
    this.cancelCrossfadeTimers();
    this.stopClock();
    this.stopPinkNoiseLayer();

    // Retire the inactive deck cleanly if we paused mid-crossfade
    const inactive = this.getInactiveDeck();
    if (this.hasLiveAudio(inactive)) {
      this.retireDeckSmoothly(inactive, 0.08);
    }

    const fadeSec = Math.max(0.06, options?.softFadeSec ?? 0.45);
    const ctx = sharedAudioContext.ensureContext();
    active.pausedOffsetSec = this.currentTime;

    const finalizePause = () => {
      if (token !== this.transitionToken) return;
      if (active.audioEl) {
        try {
          active.audioEl.pause();
        } catch {}
      }
      if (active.procedural) {
        active.procedural.stopImmediate();
        active.procedural = null;
      }
      if (active.bufferDeck) {
        active.bufferDeck.stopImmediate();
        active.bufferDeck = null;
      }
    };

    // Ramp the dedicated `retireGain` (`1 -> 0`) smoothly to exact 0 without ever reading `deckGain.value`!
    if (ctx && active.gainChain) {
      scheduleDeckMicroRetire(ctx, active.gainChain, fadeSec, finalizePause);
    } else {
      const pauseTimer = setTimeout(finalizePause, Math.round(fadeSec * 1000) + 25);
      (pauseTimer as unknown as { unref?: () => void })?.unref?.();
    }

    this.state = 'PAUSED';
    void updateMusicPreferences({ lastPositionSec: Math.round(this.currentTime) });
    this.syncMediaSession();
    this.emit();
  }

  public async resume(): Promise<boolean> {
    unlockWebAudioOnGesture();
    const active = this.getActiveDeck();
    if (!active.track) {
      const fallbackId =
        this.prefs.lastTrackId ||
        this.lastResolution?.trackId ||
        this.catalog.tracks[0]?.id;
      if (!fallbackId) return false;
      return this.playTrack(fallbackId, {
        userInitiated: true,
        seekSec: this.prefs.lastTrackId === fallbackId ? this.prefs.lastPositionSec : 0,
      });
    }

    if (this.isPlayingState()) return true;

    // Restore sleepGain cleanly only when user explicitly starts/resumes new playback
    this.sleepFadeMultiplier = 1;
    this.applySleepFadeMultiplier(1);

    if (active.customMount) {
      return this.playCustomProceduralDeck(active.track, active.customMount, { userInitiated: true });
    }

    const token = ++this.transitionToken;
    await sharedAudioContext.unlock();
    if (token !== this.transitionToken) return false;

    if (active.audioEl) {
      try {
        const ctx = sharedAudioContext.ensureContext();
        if (ctx && active.gainChain) {
          active.gainChain.retired = false;
          rampGainSmoothly(active.gainChain.retireGain.gain, ctx, 1.0, 0.35, 'linear');
        }
        await active.audioEl.play();
        if (token !== this.transitionToken) {
          try {
            active.audioEl.pause();
          } catch {}
          return false;
        }
        this.state = 'PLAYING';
        this.lastUserActivityMs = Date.now();
        this.startClock();
        this.syncMediaSession();
        this.emit();
        return true;
      } catch {
        if (token !== this.transitionToken) return false;
        return this.playTrack(active.track.id, { userInitiated: true, seekSec: this.currentTime, forceRestart: true });
      }
    }

    return this.playTrack(active.track.id, { userInitiated: true, seekSec: active.pausedOffsetSec, forceRestart: true });
  }

  public async togglePlayPause(): Promise<void> {
    unlockWebAudioOnGesture();
    if (this.isPlayingState()) {
      this.pause();
    } else {
      await this.resume();
    }
  }

  public stop(options?: { immediate?: boolean }): void {
    ++this.transitionToken;
    this.cancelCrossfadeTimers();
    this.stopClock();
    this.stopPinkNoiseLayer(Boolean(options?.immediate));
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (options?.immediate) {
      this.flushRetiringDecksImmediate();
      this.teardownDeck(this.decks.A);
      this.teardownDeck(this.decks.B);
    } else {
      this.retireDeckSmoothly(this.decks.A, 0.065);
      this.retireDeckSmoothly(this.decks.B, 0.065);
    }
    this.cancelScheduledSleepFade();
    this.state = 'STOPPED';
    this.currentTime = 0;
    this.duration = 0;
    this.sleepTimer = { ...DEFAULT_SLEEP_TIMER, fadeSec: this.sleepTimer.fadeSec };
    this.syncMediaSession();
    this.emit();
  }

  public seek(seconds: number): void {
    const active = this.getActiveDeck();
    if (!active.track) return;
    const clamped = Math.max(0, Math.min(this.duration || active.track.durationSec || 0, seconds));
    this.currentTime = clamped;
    active.pausedOffsetSec = clamped;
    active.startEpochMs = Date.now();
    if (active.audioEl && Number.isFinite(active.audioEl.duration)) {
      try {
        active.audioEl.currentTime = clamped;
      } catch {}
    } else if (active.isGaplessBuffer && active.bufferDeck) {
      // Phase 1e: fresh AudioBufferSourceNode via start(when, offset) behind 30 ms equal-power crossfade!
      active.bufferDeck.seek(clamped);
    }
    this.syncMediaSession();
    this.emit();
  }

  public async nextTrack(): Promise<void> {
    const nextId = this.getNextTrackId();
    if (nextId) {
      await this.playTrack(nextId, {
        userInitiated: true,
        listeningSession: this.explicitListeningTrackId !== null,
      });
    }
  }

  public async previousTrack(): Promise<void> {
    if (this.currentTime > 4) {
      this.seek(0);
      return;
    }
    const prevId = this.getPrevTrackId();
    if (prevId) {
      await this.playTrack(prevId, {
        userInitiated: true,
        listeningSession: this.explicitListeningTrackId !== null,
      });
    }
  }

  public async playPlaylist(
    playlistId: string,
    startTrackId?: string,
    options?: { listeningSession?: boolean }
  ): Promise<boolean> {
    const pl = this.getAllPlaylists().find((p) => p.id === playlistId || p.slug === playlistId);
    if (!pl || pl.trackIds.length === 0) return false;
    const first = startTrackId && pl.trackIds.includes(startTrackId) ? startTrackId : pl.trackIds[0];
    return this.playTrack(first, {
      playlistId: pl.id,
      queueIds: [...pl.trackIds],
      userInitiated: true,
      listeningSession: options?.listeningSession ?? pl.id.startsWith('album-'),
    });
  }

  public setSleepTimer(
    mode: 'off' | 'minutes' | 'end-of-track',
    minutes = 15,
    options?: { fadeSec?: number; startPaused?: boolean }
  ): void {
    this.cancelScheduledSleepFade();
    this.sleepFadeMultiplier = 1;
    this.applySleepFadeMultiplier(1);
    const fadeSec = Math.max(8, Math.min(20, Math.round(options?.fadeSec ?? this.sleepTimer.fadeSec ?? 12)));

    if (mode === 'off') {
      this.sleepTimer = { ...DEFAULT_SLEEP_TIMER, fadeSec };
      this.stopPinkNoiseLayer();
    } else if (mode === 'end-of-track') {
      this.sleepTimer = {
        active: true,
        paused: false,
        mode: 'end-of-track',
        totalMinutes: 0,
        remainingSec: Math.max(0, Math.round(this.duration - this.currentTime)),
        remainingMs: Math.max(0, Math.round((this.duration - this.currentTime) * 1000)),
        endsAt: null,
        fadeSec,
        fadingOut: false,
      };
      this.stopPinkNoiseLayer();
    } else {
      const mins = Math.max(1, Math.min(180, Math.round(minutes)));
      const remainingMs = mins * 60 * 1000;
      const startPaused = Boolean(options?.startPaused);
      this.sleepTimer = {
        active: true,
        paused: startPaused,
        mode: 'minutes',
        totalMinutes: mins,
        remainingSec: mins * 60,
        remainingMs,
        endsAt: startPaused ? null : Date.now() + remainingMs,
        fadeSec,
        fadingOut: false,
      };
      if (!startPaused) {
        this.scheduleAudioClockSleepFade(remainingMs, fadeSec);
      }
      this.syncPinkNoiseLayer();
    }
    this.emit();
  }

  public pauseSleepTimer(): void {
    if (!this.sleepTimer.active || this.sleepTimer.mode !== 'minutes' || this.sleepTimer.paused) return;
    const remainingMs = this.sleepTimer.endsAt !== null
      ? Math.max(0, this.sleepTimer.endsAt - Date.now())
      : (this.sleepTimer.remainingMs ?? this.sleepTimer.remainingSec * 1000);
    this.cancelScheduledSleepFade();
    this.sleepFadeMultiplier = 1;
    this.applySleepFadeMultiplier(1);
    this.sleepTimer = {
      ...this.sleepTimer,
      paused: true,
      endsAt: null,
      remainingMs,
      remainingSec: Math.ceil(remainingMs / 1000),
      fadingOut: false,
    };
    this.stopPinkNoiseLayer();
    this.emit();
  }

  public resumeSleepTimer(): void {
    if (!this.sleepTimer.active || this.sleepTimer.mode !== 'minutes' || !this.sleepTimer.paused) return;
    const remMs = Math.max(1000, this.sleepTimer.remainingMs ?? this.sleepTimer.remainingSec * 1000);
    const fadeSec = Math.max(8, Math.min(20, this.sleepTimer.fadeSec ?? 12));
    this.sleepFadeMultiplier = 1;
    this.applySleepFadeMultiplier(1);
    this.sleepTimer = {
      ...this.sleepTimer,
      paused: false,
      remainingMs: remMs,
      remainingSec: Math.ceil(remMs / 1000),
      endsAt: Date.now() + remMs,
      fadeSec,
      fadingOut: false,
    };
    this.scheduleAudioClockSleepFade(remMs, fadeSec);
    this.syncPinkNoiseLayer();
    this.emit();
  }

  public extendSleepTimer(addMinutes = 5): void {
    if (!this.sleepTimer.active || this.sleepTimer.mode !== 'minutes') return;
    const addMs = Math.max(1, Math.round(addMinutes)) * 60 * 1000;
    const curRemMs =
      !this.sleepTimer.paused && this.sleepTimer.endsAt !== null
        ? Math.max(0, this.sleepTimer.endsAt - Date.now())
        : Math.max(0, this.sleepTimer.remainingMs ?? this.sleepTimer.remainingSec * 1000);
    const nextRemMs = curRemMs + addMs;
    const fadeSec = Math.max(8, Math.min(20, this.sleepTimer.fadeSec ?? 12));
    this.sleepFadeMultiplier = 1;
    this.applySleepFadeMultiplier(1);
    this.sleepTimer = {
      ...this.sleepTimer,
      totalMinutes: this.sleepTimer.totalMinutes + Math.round(addMinutes),
      remainingMs: nextRemMs,
      remainingSec: Math.ceil(nextRemMs / 1000),
      endsAt: this.sleepTimer.paused ? null : Date.now() + nextRemMs,
      fadeSec,
      fadingOut: false,
    };
    if (!this.sleepTimer.paused) {
      this.scheduleAudioClockSleepFade(nextRemMs, fadeSec);
    }
    this.emit();
  }

  public setSleepTimerFadeSec(fadeSec: number): void {
    const clean = Math.max(8, Math.min(20, Math.round(fadeSec)));
    this.sleepTimer = { ...this.sleepTimer, fadeSec: clean };
    if (this.sleepTimer.active && this.sleepTimer.mode === 'minutes' && !this.sleepTimer.paused && this.sleepTimer.endsAt) {
      const remMs = Math.max(0, this.sleepTimer.endsAt - Date.now());
      this.scheduleAudioClockSleepFade(remMs, clean);
    }
    this.emit();
  }

  public setMusicVolumeLive(vol01: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(vol01) ? vol01 : 0));
    const targetMusic = this.prefs.voiceOnly && clamped > 0.005 ? perceptualSliderToGain(clamped) : (this.prefs.voiceOnly || !this.prefs.musicEnabled ? 0 : perceptualSliderToGain(clamped));
    const ctx = sharedAudioContext.ensureContext();
    if (ctx && this.channelGain) {
      try {
        this.channelGain.gain.setTargetAtTime(targetMusic, ctx.currentTime, 0.025);
      } catch {
        this.channelGain.gain.value = targetMusic;
      }
    }
  }

  public async setMusicVolume(vol01: number): Promise<void> {
    await updateMusicPreferences({ musicVolume: vol01, voiceOnly: vol01 <= 0.005 ? this.prefs.voiceOnly : false });
  }

  public async setNarrationVolume(vol01: number): Promise<void> {
    await updateMusicPreferences({ narrationVolume: vol01 });
  }

  public async setEffectsVolume(vol01: number): Promise<void> {
    await updateMusicPreferences({ effectsVolume: vol01 });
  }

  public async setVoiceOnly(voiceOnly: boolean): Promise<void> {
    await updateMusicPreferences({ voiceOnly });
    if (voiceOnly && this.isPlayingState()) {
      this.pause({ softFadeSec: 0.6 });
    }
    this.applyChannelVolumes();
    this.emit();
  }

  /**
   * Evaluates the Content-to-Music Rules Engine whenever the user opens a new
   * scripture, chapter, stanza, ritual, place, or focus view.
   *
   * - Never auto-plays with sound without prior explicit user enablement.
   * - Immediately fades music out gently when landing on a Sacred Silence text.
   * - Respects manual user lock (offers non-intrusive `suggestedResolution` instead of jarring swap).
   */
  public applyContentContext(ctx: ContentMusicContext): MusicRuleResolution {
    this.init();
    this.lastContentContext = ctx;

    const previewDrafts =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('musicPreview') === 'draft';

    const resolution = resolveMusicForContext(ctx, this.catalog, {
      useTimeOfDay: this.prefs.useTimeOfDay,
      preferredMoods: this.prefs.preferredMoods,
      includeDrafts: previewDrafts,
      readingMode: this.isInReadingMode(),
      soundProfile: this.prefs.soundProfile,
    });

    this.lastResolution = resolution;
    this.isSilentContext = resolution.isSilent;

    if (resolution.isSilent) {
      this.suggestedResolution = null;
      this.explicitListeningTrackId = null;
      if (this.isPlayingState()) {
        this.pause({ softFadeSec: 1.5 });
      }
      this.emit();
      return resolution;
    }

    if (!resolution.trackId) {
      this.emit();
      return resolution;
    }

    const activeTrackId = this.getActiveDeck().track?.id;
    if (this.prefs.musicEnabled && !this.prefs.voiceOnly && this.isPlayingState()) {
      if (this.userLockedTrack && activeTrackId && activeTrackId !== resolution.trackId) {
        this.suggestedResolution = resolution;
      } else if (activeTrackId !== resolution.trackId) {
        this.suggestedResolution = null;
        void this.playTrack(resolution.trackId, {
          playlistId: resolution.playlistId || null,
          queueIds: resolution.trackPoolIds,
          userInitiated: false,
        });
      }
    } else if (!this.userLockedTrack) {
      this.suggestedResolution = resolution;
    }

    this.emit();
    return resolution;
  }

  public async acceptSuggestedMusic(): Promise<boolean> {
    const res = this.suggestedResolution || this.lastResolution;
    if (!res || res.isSilent || !res.trackId) return false;
    this.userLockedTrack = false;
    this.suggestedResolution = null;
    await updateMusicPreferences({ musicEnabled: true, voiceOnly: false, readingPromptDismissed: true });
    return this.playTrack(res.trackId, {
      playlistId: res.playlistId || null,
      queueIds: res.trackPoolIds,
      userInitiated: false,
    });
  }

  public async enableReadingAmbienceFromGesture(): Promise<boolean> {
    await updateMusicPreferences({ musicEnabled: true, voiceOnly: false, readingPromptDismissed: true });
    const res = this.lastResolution;
    if (res?.isSilent) {
      this.isSilentContext = true;
      this.emit();
      return false;
    }
    const targetTrackId =
      res?.trackId ||
      this.prefs.lastTrackId ||
      this.catalog.tracks[0]?.id;
    if (!targetTrackId) return false;
    this.userLockedTrack = false;
    return this.playTrack(targetTrackId, {
      playlistId: res?.playlistId || this.prefs.lastPlaylistId || null,
      queueIds: res?.trackPoolIds?.length ? res.trackPoolIds : this.catalog.tracks.map((t) => t.id),
      userInitiated: false,
    });
  }

  private syncMediaSession(): void {
    const nar = getAudioEngineSnapshot();
    const narrationActive = Boolean(nar.mode !== 'idle' && (nar.isPlaying || nar.padId));
    const epoch = ++this.mediaSessionSyncEpoch;
    const isStale = () => epoch !== this.mediaSessionSyncEpoch;
    const shouldKeepAlive = this.isPlayingState() && this.isOfflineTrack;
    setWebAudioSessionPlaybackMode(shouldKeepAlive);

    if (narrationActive && nar.isPlaying) {
      const handlers: MediaSessionHandlers = {
        onPlay: () => {
          if (!isStale()) resumeAudioNow();
        },
        onPause: () => {
          if (!isStale()) pauseAudioNow();
        },
        onNext: () => {
          if (!isStale()) this.narrationHandlersOverride.onNext?.();
        },
        onPrevious: () => {
          if (!isStale()) this.narrationHandlersOverride.onPrev?.();
        },
        onSeekTo: (s) => {
          if (!isStale()) seekAudioNow(s);
        },
      };
      updateMediaSessionMetadata(
        {
          activeChannel: 'narration',
          title: nar.padId || 'श्री हित चौरासी पद',
          artist: 'Vrindopnishad',
          album: 'Vrindopnishad Sacred Recitation',
          isPlaying: nar.isPlaying,
          isFiniteTrack: Number.isFinite(nar.duration) && nar.duration > 0,
          durationSec: nar.duration,
          positionSec: nar.currentTime,
          playbackRate: nar.playbackRate,
        },
        handlers
      );
      return;
    }

    const activeTrack = this.getActiveDeck().track;
    const capturedToken = this.transitionToken;
    const guardTransition = (fn: () => void) => {
      if (isStale() || (this.state === 'CROSSFADING' && this.transitionToken !== capturedToken)) return;
      fn();
    };
    if (activeTrack && (this.isPlayingState() || this.state === 'PAUSED')) {
      updateMediaSessionMetadata(
        buildMusicTrackMediaState(activeTrack, this.isPlayingState(), this.currentTime, this.duration),
        {
          onPlay: () => guardTransition(() => { void this.resume(); }),
          onPause: () => guardTransition(() => this.pause()),
          onNext: () => guardTransition(() => { void this.nextTrack(); }),
          onPrevious: () => guardTransition(() => { void this.previousTrack(); }),
          onSeekTo: (s) => guardTransition(() => this.seek(s)),
          onStop: () => guardTransition(() => this.stop()),
        }
      );
    } else {
      updateMediaSessionMetadata(
        {
          activeChannel: 'none',
          title: '',
          artist: 'Vrindopnishad',
          album: '',
          isPlaying: false,
          isFiniteTrack: false,
          durationSec: 0,
          positionSec: 0,
          playbackRate: 1,
        },
        {
          onPlay: () => {},
          onPause: () => {},
          onNext: () => {},
          onPrevious: () => {},
        }
      );
    }
  }
  public setActiveNarrationLufs(integratedLufs: number): void {
    if (!Number.isFinite(integratedLufs)) return;
    this.activeNarrationLufs = Math.max(-36, Math.min(-6, integratedLufs));
    if (this.isDucked) {
      this.applyDuckingGain(true);
    }
    this.emit();
  }

  public async setClearVoiceMode(enabled: boolean): Promise<void> {
    await updateMusicPreferences({ clearVoiceMode: enabled });
    if (this.isDucked) {
      this.applyDuckingGain(true);
    }
    this.emit();
  }

  public async setTargetDuckingLu(targetLu: number, allowOverride = false): Promise<void> {
    await updateMusicPreferences({
      targetDuckingLu: targetLu,
      allowDuckingOverride: allowOverride,
      duckingDb: -Math.round(targetLu),
    });
    if (this.isDucked) {
      this.applyDuckingGain(true);
    }
    this.emit();
  }

  public async setSoundProfile(profile: SoundProfile): Promise<void> {
    await updateMusicPreferences({ soundProfile: profile });
    if (profile === 'sleep') {
      const fadeMins = Math.max(20, Math.min(40, this.prefs.sleepFadeMinutes || 30));
      this.setSleepTimer('minutes', fadeMins);
    }
    if (this.lastContentContext) {
      this.applyContentContext(this.lastContentContext);
    }
    this.syncPinkNoiseLayer();
    this.emit();
  }

  public async startSleepSession(minutes = 30, withPinkNoise = false): Promise<boolean> {
    const clampedMins = Math.max(20, Math.min(40, Math.round(minutes)));
    await updateMusicPreferences({
      musicEnabled: true,
      voiceOnly: false,
      soundProfile: 'sleep',
      sleepPinkNoise: withPinkNoise,
      sleepFadeMinutes: clampedMins,
    });
    this.setSleepTimer('minutes', clampedMins);
    const sleepTrack =
      this.catalog.tracks.find((t) => t.soundProfile === 'sleep' && t.status === 'published') ||
      this.pickReadingSafeFallbackTrack();
    if (!sleepTrack) return false;
    const ok = await this.playTrack(sleepTrack.id, { userInitiated: true });
    if (ok) this.syncPinkNoiseLayer();
    return ok;
  }

  public async setTuningHz(tuningHz: ReferencePitchHz): Promise<void> {
    await updateMusicPreferences({ tuningHz });
    naadAcoustics.setTuningHz(tuningHz);
    const active = this.getActiveDeck();
    if (active.track?.synthesisPreset && this.isPlayingState()) {
      void this.playTrack(active.track.id, { userInitiated: false, forceRestart: true });
    }
  }

  public async setTanpuraSa(sa: ChromaticSaKey): Promise<void> {
    await updateMusicPreferences({ tanpuraSa: sa });
    naadAcoustics.setPitchKey(sa);
  }

  public dispose(): void {
    this.stopPinkNoiseLayer(true);
    this.stop({ immediate: true });
    if (this.idleCheckTimer) {
      clearInterval(this.idleCheckTimer);
      this.idleCheckTimer = null;
    }
    if (this.duckRestoreTimer) {
      clearTimeout(this.duckRestoreTimer);
      this.duckRestoreTimer = null;
    }
  }
}

export const musicEngine = new VrindopnishadMusicEngine();
