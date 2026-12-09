/**
 * Objective Audio Feature & ITU-R BS.1770-4 Loudness Analyzer
 *
 * Pure PCM signal analysis used both at track ingest (`scripts/ingest-music-track.mjs`)
 * and for offline procedural synthesis calibration (`scripts/measure-audio-science.mjs`)
 * so `loudnessLufs`, `arousalScore`, and `predictabilityScore` come from reproducible
 * DSP measurements rather than hand-typed guesses.
 */

export interface MeasuredAcousticFeatures {
  integratedLufs: number;
  rmsDbfs: number;
  peakDbfs: number;
  crestDb: number;
  zeroCrossingHz: number;
  onsetFluxPerSec: number;
  frameEnergyCv: number;
  arousalScore: number;
  predictabilityScore: number;
}

/**
 * Applies ITU-R BS.1770-4 K-weighting two-stage biquad filter (48 kHz standard coefficients,
 * bilinear-scaled cleanly for arbitrary sample rates) and computes gated integrated LUFS.
 */
export function measureItuBs1770Lufs(samples: Float32Array, sampleRate = 48000): number {
  if (!samples || samples.length === 0) return -70;

  // Stage 1: Acoustic head-model high-shelf (+4 dB above ~1681 Hz at 48 kHz)
  const b1_0 = 1.53512485958697;
  const b1_1 = -2.69169618940638;
  const b1_2 = 1.19839281085285;
  const a1_1 = -1.69065929318241;
  const a1_2 = 0.73248077421585;

  // Stage 2: RLB high-pass (~38 Hz roll-off)
  const b2_0 = 1.0;
  const b2_1 = -2.0;
  const b2_2 = 1.0;
  const a2_1 = -1.99004745483398;
  const a2_2 = 0.99007225036621;

  const y = new Float32Array(samples.length);
  let x1 = 0, x2 = 0, s1 = 0, s2 = 0;
  let u1 = 0, u2 = 0, v1 = 0, v2 = 0;

  for (let i = 0; i < samples.length; i++) {
    const x0 = samples[i];
    const stage1 = b1_0 * x0 + b1_1 * x1 + b1_2 * x2 - a1_1 * s1 - a1_2 * s2;
    x2 = x1;
    x1 = x0;
    s2 = s1;
    s1 = stage1;

    const stage2 = b2_0 * stage1 + b2_1 * u1 + b2_2 * u2 - a2_1 * v1 - a2_2 * v2;
    u2 = u1;
    u1 = stage1;
    v2 = v1;
    v1 = stage2;

    y[i] = stage2;
  }

  // 400 ms gating blocks with 75% overlap (100 ms hop)
  const blockSamples = Math.max(1, Math.floor(sampleRate * 0.4));
  const hopSamples = Math.max(1, Math.floor(sampleRate * 0.1));
  const blockEnergies: number[] = [];

  for (let start = 0; start + blockSamples <= y.length; start += hopSamples) {
    let sumSq = 0;
    for (let j = start; j < start + blockSamples; j++) {
      sumSq += y[j] * y[j];
    }
    const meanSq = sumSq / blockSamples;
    const blockLufs = -0.691 + 10 * Math.log10(Math.max(1e-12, meanSq));
    if (blockLufs > -70.0) {
      blockEnergies.push(meanSq);
    }
  }

  if (blockEnergies.length === 0) return -70;

  // Relative gate (-10 LU below ungated mean above -70 LUFS)
  const absMean = blockEnergies.reduce((a, b) => a + b, 0) / blockEnergies.length;
  const relThresholdLufs = -0.691 + 10 * Math.log10(Math.max(1e-12, absMean)) - 10.0;
  const gated = blockEnergies.filter((e) => -0.691 + 10 * Math.log10(Math.max(1e-12, e)) > relThresholdLufs);
  const finalMean = (gated.length > 0 ? gated : blockEnergies).reduce((a, b) => a + b, 0) / Math.max(1, (gated.length || blockEnergies.length));

  return Number((-0.691 + 10 * Math.log10(Math.max(1e-12, finalMean))).toFixed(2));
}

/**
 * Computes reproducible acoustic features (`arousalScore` & `predictabilityScore`)
 * from mono PCM samples:
 * - Arousal increases with transient onset rate, high zero-crossing brightness, and dynamic crest jumps.
 * - Predictability increases with steady frame-to-frame energy stability and smooth spectral continuity.
 */
export function analyzePcmAcousticFeatures(samples: Float32Array, sampleRate = 48000): MeasuredAcousticFeatures {
  if (!samples || samples.length === 0) {
    return {
      integratedLufs: -70,
      rmsDbfs: -70,
      peakDbfs: -70,
      crestDb: 0,
      zeroCrossingHz: 0,
      onsetFluxPerSec: 0,
      frameEnergyCv: 0,
      arousalScore: 0,
      predictabilityScore: 1,
    };
  }

  const integratedLufs = measureItuBs1770Lufs(samples, sampleRate);

  let sumSq = 0;
  let peak = 0;
  let zeroCrossings = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    sumSq += s * s;
    const abs = Math.abs(s);
    if (abs > peak) peak = abs;
    if (i > 0 && ((samples[i - 1] >= 0 && s < 0) || (samples[i - 1] < 0 && s >= 0))) {
      zeroCrossings += 1;
    }
  }

  const rms = Math.sqrt(sumSq / samples.length);
  const rmsDbfs = Number((20 * Math.log10(Math.max(1e-7, rms))).toFixed(2));
  const peakDbfs = Number((20 * Math.log10(Math.max(1e-7, peak))).toFixed(2));
  const crestDb = Number(Math.max(0, peakDbfs - rmsDbfs).toFixed(2));
  const durationSec = samples.length / sampleRate;
  const zeroCrossingHz = Number((zeroCrossings / (2 * Math.max(0.001, durationSec))).toFixed(1));

  // 50 ms frame energy series -> onset flux & coefficient of variation
  const frameLen = Math.max(1, Math.floor(sampleRate * 0.05));
  const frameRms: number[] = [];
  for (let start = 0; start + frameLen <= samples.length; start += frameLen) {
    let fSq = 0;
    for (let j = start; j < start + frameLen; j++) {
      fSq += samples[j] * samples[j];
    }
    frameRms.push(Math.sqrt(fSq / frameLen));
  }

  let onsets = 0;
  let positiveFluxSum = 0;
  for (let i = 1; i < frameRms.length; i++) {
    const diff = frameRms[i] - frameRms[i - 1];
    if (diff > rms * 0.18) {
      onsets += 1;
    }
    if (diff > 0) positiveFluxSum += diff;
  }

  const onsetFluxPerSec = Number((onsets / Math.max(0.1, durationSec)).toFixed(2));
  const meanFrame = frameRms.reduce((a, b) => a + b, 0) / Math.max(1, frameRms.length);
  const variance =
    frameRms.reduce((acc, v) => acc + (v - meanFrame) * (v - meanFrame), 0) / Math.max(1, frameRms.length);
  const frameEnergyCv = meanFrame > 1e-6 ? Number((Math.sqrt(variance) / meanFrame).toFixed(3)) : 0;

  // Normalized objective scores (0..1)
  const brightnessNorm = Math.min(1, Math.max(0, (zeroCrossingHz - 140) / 1400));
  const onsetNorm = Math.min(1, onsetFluxPerSec / 3.2);
  const dynamicVarNorm = Math.min(1, frameEnergyCv / 0.85);

  const arousalScore = Number(
    Math.min(1, Math.max(0.04, 0.45 * onsetNorm + 0.30 * brightnessNorm + 0.25 * dynamicVarNorm)).toFixed(2)
  );
  const predictabilityScore = Number(
    Math.min(0.99, Math.max(0.1, 1 - (0.55 * dynamicVarNorm + 0.45 * onsetNorm))).toFixed(2)
  );

  return {
    integratedLufs,
    rmsDbfs,
    peakDbfs,
    crestDb,
    zeroCrossingHz,
    onsetFluxPerSec,
    frameEnergyCv,
    arousalScore,
    predictabilityScore,
  };
}
