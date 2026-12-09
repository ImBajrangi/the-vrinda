/**
 * ExperimentalSoundLabSection — Lazy-Loaded Opt-In Experimental Lab (Part A7, A9, B, D)
 *
 * Strictly OFF by default. Carries honest "Experimental" badges and non-clinical copy:
 * 1. Adaptive 5-Stem Contextual Mixer (thins during reading, swells with scholar-reviewed mood vectors)
 * 2. Binaural / Auditory Beats Synthesizer (mandatory stereo headphones confirmation,
 *    carrier 200-500 Hz < 1000 Hz, beat 1-30 Hz, hard volume ceiling, 1-tap instant exit)
 * 3. Local-Only Biometric Adaptation (Web Bluetooth HR or manual breathing rate,
 *    processed 100% locally in-browser, 1-click disconnect & purge)
 * 4. Opt-In Silence-Controlled A/B Telemetry, 1-Tap Calm/Focus Rating & 1-Click Data Deletion
 */

import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, FlaskConical, Headphones, Layers, Shield, Trash2 } from 'lucide-react';
import {
  BINAURAL_MAX_SAFE_VOLUME,
  experimentalSoundLab,
  type ExperimentalLabSnapshot,
} from '../../audio/experimentalLab';
import { adaptiveStemsEngine, type StemGainMap } from '../../audio/adaptiveStemsEngine';
import {
  PRE_REGISTERED_EXPERIMENTS,
  getActiveExperimentAssignment,
  recordExperimentMetric,
} from '../../audio/musicExperiments';
import { purgeAllUserMusicData, updateMusicPreferences } from '../../audio/musicPreferences';
import { computeSaFrequencyHz } from '../../utils/naadAcoustics';
import { IOSSpinner } from '../common/IOSActivityIndicator';
import type { MusicEngineSnapshot } from '../../types/music';

export interface ExperimentalSoundLabSectionProps {
  musicSnap: MusicEngineSnapshot;
}

export const ExperimentalSoundLabSection: React.FC<ExperimentalSoundLabSectionProps> = ({ musicSnap }) => {
  const prefs = musicSnap.preferences;
  const [labSnap, setLabSnap] = useState<ExperimentalLabSnapshot>(() => experimentalSoundLab.getSnapshot());
  const [beatMode, setBeatMode] = useState<'binaural' | 'isochronic'>('binaural');
  const [carrierHz, setCarrierHz] = useState(320);
  const [beatHz, setBeatHz] = useState(10);
  const [headphonesConfirmed, setHeadphonesConfirmed] = useState(false);
  const [lowVolumeConfirmed, setLowVolumeConfirmed] = useState(false);
  const [manualBreathBpm, setManualBreathBpm] = useState(6);
  const [stemsActive, setStemsActive] = useState(() => adaptiveStemsEngine.isActive());
  const [stemMix, setStemMix] = useState<StemGainMap>(() => adaptiveStemsEngine.getCurrentMix());
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [ratingSubmitted, setRatingSubmitted] = useState<string | null>(null);
  const [purgeDone, setPurgeDone] = useState(false);

  useEffect(() => {
    return experimentalSoundLab.subscribe(setLabSnap);
  }, []);

  const handleToggleStems = async () => {
    if (busyKey) return;
    setBusyKey('stems');
    try {
      if (stemsActive) {
        adaptiveStemsEngine.stop();
        setStemsActive(false);
        await updateMusicPreferences({ adaptiveStemsEnabled: false });
      } else {
        const saHz = computeSaFrequencyHz(prefs.tanpuraSa, prefs.tuningHz);
        const ok = await adaptiveStemsEngine.start({
          baseSaHz: saHz,
          tuningHz: prefs.tuningHz,
          volume01: prefs.musicVolume,
          context: {
            mode: musicSnap.isReadingModeContext ? 'reading' : 'listening',
            soundProfile: musicSnap.activeSoundProfile,
            readingScrollPace: 'still',
            sessionMinutes: 1,
            biometricCalmRatio: labSnap.calmRatio,
          },
        });
        setStemsActive(ok);
        setStemMix(adaptiveStemsEngine.getCurrentMix());
        await updateMusicPreferences({ adaptiveStemsEnabled: ok });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleBinaural = async () => {
    if (busyKey) return;
    setBusyKey('binaural');
    try {
      if (labSnap.binauralActive) {
        experimentalSoundLab.stopBinaural();
        await updateMusicPreferences({ experimentalBinauralOptIn: false });
      } else {
        const res = await experimentalSoundLab.startBinaural({
          mode: beatMode,
          carrierHz,
          beatHz,
          headphonesConfirmed,
          volume01: Math.min(BINAURAL_MAX_SAFE_VOLUME, labSnap.binauralConfig.volume01),
        });
        if (res.ok) {
          await updateMusicPreferences({ experimentalBinauralOptIn: true });
        }
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickRating = async (score: number) => {
    if (busyKey) return;
    setBusyKey(`rate:${score}`);
    try {
      if (!prefs.experimentTelemetryOptIn) {
        await updateMusicPreferences({ experimentTelemetryOptIn: true });
      }
      await recordExperimentMetric({
        experimentId: PRE_REGISTERED_EXPERIMENTS[0].id,
        eventType: 'calm_rating',
        value: score,
        readingMode: musicSnap.isReadingModeContext,
      });
      setRatingSubmitted(`Recorded ${score}/5 (thank you!)`);
    } finally {
      setBusyKey(null);
    }
  };

  const handlePurgeAll = async () => {
    if (busyKey) return;
    setBusyKey('purge');
    try {
      experimentalSoundLab.dispose();
      adaptiveStemsEngine.stop();
      setStemsActive(false);
      await purgeAllUserMusicData();
      setPurgeDone(true);
    } finally {
      setBusyKey(null);
    }
  };

  const activeExpAssignment = prefs.experimentTelemetryOptIn
    ? getActiveExperimentAssignment(PRE_REGISTERED_EXPERIMENTS[0].id)
    : null;

  return (
    <div data-testid="experimental-sound-lab" className="space-y-2.5 max-h-[270px] overflow-y-auto pr-0.5 custom-scroll">
      <div className="rounded-[14px] bg-amber-50 dark:bg-[#2A2116] border border-amber-500/30 p-2.5 text-[11px] font-serif text-[#422006] dark:text-[#FEF08A] flex items-start gap-2">
        <FlaskConical className="w-4 h-4 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold">Experimental Sound Lab · Opt-In Only (Off by Default)</p>
          <p className="text-[10.5px] opacity-90">
            Scientific results for these tools are early or mixed. Offered strictly for personal exploration only.
          </p>
        </div>
      </div>

      {/* 1. Adaptive 5-Stem Contextual Mixer */}
      <div className="rounded-[14px] bg-[#FAF8F4] dark:bg-[#1E1812] border border-amber-900/10 dark:border-[#322920] p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Layers className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15] shrink-0" />
            <span className="font-serif font-bold text-[11.5px] text-[#1C140D] dark:text-[#F5EFE6] truncate">
              Adaptive 5-Stem Mixer
            </span>
            <span className="px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-[9px] font-mono font-bold">
              Experimental
            </span>
          </div>
          <button
            type="button"
            data-testid="adaptive-stems-toggle"
            disabled={busyKey === 'stems'}
            aria-busy={busyKey === 'stems'}
            onClick={() => void handleToggleStems()}
            className={`px-2.5 py-1 rounded-full text-[11px] font-serif font-bold cursor-pointer inline-flex items-center gap-1 ${
              stemsActive
                ? 'bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold'
                : 'bg-white dark:bg-[#14100C] text-[#5C4B3B] dark:text-[#C4B9A8] border border-amber-900/15 dark:border-[#3A3024]'
            }`}
          >
            {busyKey === 'stems' && <IOSSpinner size="xs" theme="current" />}
            <span>{stemsActive ? 'Stop Stems' : 'Try Stems'}</span>
          </button>
        </div>
        <p className="text-[10.5px] font-serif text-[#5C4B3B] dark:text-[#B8AE9F]">
          Thins melody &amp; pulse during reading; softly swells layers using scholar-reviewed verse mood vectors.
        </p>
        {stemsActive && (
          <div className="grid grid-cols-5 gap-1 pt-0.5 text-center font-mono text-[9.5px]">
            {(['drone', 'pad', 'ambience', 'soft_melody', 'pulse'] as const).map((k) => (
              <div key={k} className="rounded-[8px] bg-white dark:bg-[#14100C] p-1 border border-amber-900/10">
                <div className="text-[#6B5B4B] dark:text-[#B8AE9F] truncate">{k.replace('_', ' ')}</div>
                <div className="font-bold text-[#1C140D] dark:text-[#FEF08A]">{Math.round(stemMix[k] * 100)}%</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. Binaural Beats Lab (Headphones Mandatory, Carrier < 1000 Hz, Hard Volume Ceiling) */}
      <div className="rounded-[14px] bg-[#FAF8F4] dark:bg-[#1E1812] border border-amber-900/10 dark:border-[#322920] p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Headphones className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15] shrink-0" />
            <span className="font-serif font-bold text-[11.5px] text-[#1C140D] dark:text-[#F5EFE6]">
              Binaural &amp; Isochronic Lab
            </span>
            <span className="px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-[9px] font-mono font-bold">
              Experimental · Mixed Results
            </span>
          </div>
          {labSnap.binauralActive && (
            <button
              type="button"
              data-testid="binaural-instant-exit"
              onClick={() => experimentalSoundLab.stopBinaural()}
              className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10.5px] font-bold cursor-pointer"
            >
              Instant Stop
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {(['binaural', 'isochronic'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setBeatMode(m)}
              className={`min-h-[28px] px-2.5 rounded-full text-[10px] font-mono cursor-pointer border ${
                beatMode === m
                  ? 'bg-[#1C140D] text-[#FEF08A] border-[#1C140D] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold font-bold'
                  : 'bg-white dark:bg-[#14100C] text-[#5C4B3B] dark:text-[#C4B9A8] border-amber-900/10 dark:border-[#3A3024]'
              }`}
            >
              {m === 'binaural' ? 'Binaural (Headphones)' : 'Isochronic (Soft AM)'}
            </button>
          ))}
          <button
            type="button"
            onClick={() => { setCarrierHz(280); setBeatHz(10); }}
            className="min-h-[28px] px-2 rounded-full bg-white dark:bg-[#14100C] border border-amber-900/10 dark:border-[#3A3024] text-[10px] font-mono text-[#5C4B3B] dark:text-[#C4B9A8] cursor-pointer"
          >
            10 Hz Calm
          </button>
          <button
            type="button"
            onClick={() => { setCarrierHz(320); setBeatHz(16); }}
            className="min-h-[28px] px-2 rounded-full bg-white dark:bg-[#14100C] border border-amber-900/10 dark:border-[#3A3024] text-[10px] font-mono text-[#5C4B3B] dark:text-[#C4B9A8] cursor-pointer"
          >
            16 Hz Steady
          </button>
        </div>

        <label className="flex items-center gap-2 text-[11px] font-serif text-[#1C140D] dark:text-[#F5EFE6] cursor-pointer">
          <input
            type="checkbox"
            data-testid="binaural-headphone-confirm"
            checked={headphonesConfirmed}
            onChange={(e) => setHeadphonesConfirmed(e.target.checked)}
            className="accent-amber-600 cursor-pointer"
          />
          <span>I am wearing stereo headphones (required; carrier &lt; 1000 Hz)</span>
        </label>

        <label className="flex items-center gap-2 text-[11px] font-serif text-[#1C140D] dark:text-[#F5EFE6] cursor-pointer">
          <input
            type="checkbox"
            data-testid="binaural-low-volume-confirm"
            checked={lowVolumeConfirmed}
            onChange={(e) => setLowVolumeConfirmed(e.target.checked)}
            className="accent-amber-600 cursor-pointer"
          />
          <span>I set my device / headphone volume to a low level first</span>
        </label>

        <div className="grid grid-cols-2 gap-2 text-[10.5px]">
          <label className="space-y-0.5">
            <div className="flex justify-between font-mono text-[#5C4B3B] dark:text-[#C4B9A8]">
              <span>Carrier (200–500 Hz rec.)</span>
              <span>{carrierHz} Hz</span>
            </div>
            <input
              type="range"
              min={200}
              max={500}
              step={10}
              value={carrierHz}
              onChange={(e) => setCarrierHz(Number(e.target.value))}
              className="w-full accent-amber-600 cursor-pointer"
            />
          </label>
          <label className="space-y-0.5">
            <div className="flex justify-between font-mono text-[#5C4B3B] dark:text-[#C4B9A8]">
              <span>Beat (1–30 Hz)</span>
              <span>{beatHz} Hz</span>
            </div>
            <input
              type="range"
              min={1}
              max={30}
              step={1}
              value={beatHz}
              onChange={(e) => setBeatHz(Number(e.target.value))}
              className="w-full accent-amber-600 cursor-pointer"
            />
          </label>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono text-[#6B5B4B] dark:text-[#B8AE9F]">
            L: {(carrierHz - beatHz / 2).toFixed(1)} Hz · R: {(carrierHz + beatHz / 2).toFixed(1)} Hz
          </span>
          <button
            type="button"
            data-testid="binaural-toggle-btn"
            disabled={busyKey === 'binaural' || (!labSnap.binauralActive && (!headphonesConfirmed || !lowVolumeConfirmed))}
            aria-busy={busyKey === 'binaural'}
            onClick={() => void handleToggleBinaural()}
            className="px-3 py-1 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold text-[11px] font-serif font-bold cursor-pointer disabled:opacity-45 inline-flex items-center gap-1"
          >
            {busyKey === 'binaural' && <IOSSpinner size="xs" theme="current" />}
            <span>{labSnap.binauralActive ? 'Stop Binaural' : 'Start Soft Binaural'}</span>
          </button>
        </div>
        {labSnap.errorMessage && (
          <p role="alert" className="text-[10.5px] text-rose-700 dark:text-rose-300 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3 shrink-0" />
            <span>{labSnap.errorMessage}</span>
          </p>
        )}
      </div>

      {/* 3. Local-Only Biometric Adaptation (Opt-In, Zero Server Storage) */}
      <div className="rounded-[14px] bg-[#FAF8F4] dark:bg-[#1E1812] border border-amber-900/10 dark:border-[#322920] p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15]" />
            <span className="font-serif font-bold text-[11.5px] text-[#1C140D] dark:text-[#F5EFE6]">
              Local Biometric Adaptation
            </span>
            <span className="px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-[9px] font-mono font-bold">
              Experimental · Local Only
            </span>
          </div>
          {labSnap.biometricsConnected && (
            <button
              type="button"
              onClick={() => experimentalSoundLab.revokeAndClearBiometrics()}
              className="text-[10.5px] text-rose-600 font-semibold cursor-pointer"
            >
              Disconnect &amp; Clear
            </button>
          )}
        </div>
        <p className="text-[10.5px] font-serif text-[#5C4B3B] dark:text-[#B8AE9F]">
          Processed 100% locally in your browser (zero server upload). Web Bluetooth HR works in Chromium browsers (Chrome/Edge/Android); on Safari/iOS use manual breathing pace below.
        </p>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={async () => {
              await updateMusicPreferences({ experimentalBiometricsOptIn: true });
              await experimentalSoundLab.connectLocalHeartRateSensor();
            }}
            className="px-2.5 py-1 rounded-full bg-white dark:bg-[#14100C] border border-amber-900/15 dark:border-[#3A3024] text-[10.5px] font-serif font-semibold text-[#1C140D] dark:text-[#F5EFE6] cursor-pointer"
          >
            Connect Bluetooth HR
          </button>
          <div className="inline-flex items-center gap-1.5 text-[10.5px] font-mono">
            <span className="text-[#5C4B3B] dark:text-[#B8AE9F]">Manual breath:</span>
            <input
              type="number"
              min={4}
              max={20}
              value={manualBreathBpm}
              onChange={(e) => {
                const v = Number(e.target.value);
                setManualBreathBpm(v);
                experimentalSoundLab.setManualBreathingPace(v);
              }}
              className="w-12 px-1.5 py-0.5 rounded-[8px] bg-white dark:bg-[#14100C] border border-amber-900/15 text-center"
            />
            <span className="text-[#5C4B3B] dark:text-[#B8AE9F]">bpm</span>
          </div>
        </div>
      </div>

      {/* 4. Opt-In Science Feedback, Silence-Controlled A/B & 1-Click Delete */}
      <div className="rounded-[14px] bg-[#FAF8F4] dark:bg-[#1E1812] border border-amber-900/10 dark:border-[#322920] p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-[11px] font-serif text-[#1C140D] dark:text-[#F5EFE6] cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.experimentTelemetryOptIn}
              onChange={(e) => void updateMusicPreferences({ experimentTelemetryOptIn: e.target.checked })}
              className="accent-amber-600 cursor-pointer"
            />
            <span>Join the listening study (opt-in; never overrides your music choice)</span>
          </label>
          <Shield className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
        </div>

        {activeExpAssignment && (
          <p className="text-[10px] font-mono text-[#6B5B4B] dark:text-[#B8AE9F]">
            Active study arm: {activeExpAssignment.armId}
          </p>
        )}

        <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
          <span className="text-[10.5px] font-serif text-[#5C4B3B] dark:text-[#C4B9A8]">
            How settled did this session feel? (1–5)
          </span>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                disabled={busyKey === `rate:${n}`}
                onClick={() => void handleQuickRating(n)}
                className="w-6 h-6 rounded-full bg-white dark:bg-[#14100C] border border-amber-900/15 dark:border-[#3A3024] text-[10.5px] font-mono font-bold text-[#1C140D] dark:text-[#F5EFE6] cursor-pointer"
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        {ratingSubmitted && <p className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">{ratingSubmitted}</p>}

        <div className="pt-1 border-t border-amber-900/10 dark:border-[#322920] flex items-center justify-between gap-2">
          <span className="text-[10px] font-serif text-[#6B5B4B] dark:text-[#B8AE9F]">
            {purgeDone ? 'All local & cloud audio data cleared.' : 'Delete all audio, experiment & biometric data'}
          </span>
          <button
            type="button"
            data-testid="purge-music-data-btn"
            disabled={busyKey === 'purge'}
            aria-busy={busyKey === 'purge'}
            onClick={() => void handlePurgeAll()}
            className="px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-500/20 text-[10.5px] font-serif font-bold cursor-pointer inline-flex items-center gap-1"
          >
            {busyKey === 'purge' ? <IOSSpinner size="xs" theme="current" /> : <Trash2 className="w-3 h-3" />}
            <span>Delete Data</span>
          </button>
        </div>
      </div>
    </div>
  );
};
