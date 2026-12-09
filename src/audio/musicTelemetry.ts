/**
 * Privacy-Respecting Music Telemetry
 *
 * Strictly honors both global platform analytics consent (`vrindopnishad_analytics_consent`)
 * and the dedicated music analytics opt-out preference (`prefs.analyticsOptOut`).
 * Sends zero PII, zero user IDs, and zero cookies — only anonymous aggregate play/skip/duration counts.
 */

import { isMusicApiUnavailable, markMusicApiStatus } from './musicApiClient';
import { getMusicPreferencesSync } from './musicPreferences';

const CONSENT_KEY = 'vrindopnishad_analytics_consent';

export interface MusicTelemetryPayload {
  eventType: 'play' | 'skip' | 'complete' | 'listen';
  trackId: string;
  playlistId?: string | null;
  mode: 'reading' | 'listening';
  listenSec?: number;
}

const pendingQueue: MusicTelemetryPayload[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function readPlatformAnalyticsConsent(): 'granted' | 'denied' | null {
  if (typeof window === 'undefined') return null;
  try {
    const ls = window.localStorage?.getItem(CONSENT_KEY);
    if (ls === 'granted' || ls === 'denied') return ls;
  } catch {}
  if (typeof document !== 'undefined' && typeof document.cookie === 'string') {
    const m = document.cookie.match(/(?:^|;\s*)vrindopnishad_analytics_consent=([^;]+)/);
    if (m?.[1] === 'granted' || m?.[1] === 'denied') return m[1];
  }
  return null;
}

export function canEmitMusicTelemetry(): boolean {
  if (typeof window === 'undefined') return false;
  const prefs = getMusicPreferencesSync();
  if (prefs.analyticsOptOut) return false;
  return readPlatformAnalyticsConsent() === 'granted';
}

export function recordMusicEvent(payload: MusicTelemetryPayload): void {
  if (!canEmitMusicTelemetry()) return;
  if (!payload.trackId) return;

  pendingQueue.push({
    eventType: payload.eventType,
    trackId: payload.trackId,
    playlistId: payload.playlistId || null,
    mode: payload.mode,
    listenSec: typeof payload.listenSec === 'number' ? Math.max(0, Math.round(payload.listenSec)) : undefined,
  });

  if (pendingQueue.length >= 6) {
    void flushMusicTelemetry();
    return;
  }

  if (!flushTimer) {
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flushMusicTelemetry();
    }, 4500);
    (flushTimer as unknown as { unref?: () => void })?.unref?.();
  }
}

export async function flushMusicTelemetry(): Promise<void> {
  if (pendingQueue.length === 0 || !canEmitMusicTelemetry() || isMusicApiUnavailable()) {
    pendingQueue.length = 0;
    return;
  }
  const batch = pendingQueue.splice(0, 20);
  try {
    const res = await fetch('/api/music/events', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Vrind-Analytics-Consent': 'granted',
      },
      body: JSON.stringify({ events: batch }),
      keepalive: true,
    });
    markMusicApiStatus(res.status);
  } catch {
    // Non-fatal; never retry telemetry loops aggressively
  }
}
