/**
 * Shared LayerMixer contract for focus soundscapes & stem engines.
 * Both `generativeFocusEngine` and `adaptiveStemsEngine` (plus future Phase 4-5 layers)
 * implement this interface so UI mixer sliders never become dead controls.
 */

export type LayerMixerKey = 'bed' | 'texture' | 'melody' | 'noise';

export type LayerMixerLevels = Record<LayerMixerKey, number>;

export interface LayerMixer {
  /** Updates a single layer gain [0..1] via `AudioParam.setTargetAtTime` (tau 15-50 ms). */
  setLayerLevel(layer: LayerMixerKey, level01: number, options?: { persist?: boolean }): void;
  /** Returns current layer levels [0..1]. */
  getLayerLevels(): LayerMixerLevels;
  /** Resets all four layers cleanly and persists them. */
  resetLayers(defaults?: Partial<LayerMixerLevels>): void;
}
