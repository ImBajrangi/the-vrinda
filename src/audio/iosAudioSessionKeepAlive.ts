/**
 * iOS & Mobile Background / Lock-Screen Audio Session Helper (Phase 2d)
 *
 * Strategy (per Apple WebKit behavior without breaking Web Audio narration sync):
 * 1. Feature-detect `navigator.audioSession` (iOS 16.4+) and set `type = 'playback'`
 *    so the hardware mute switch and screen lock do not silence ambient focus playback.
 * 2. Keep a tiny silent looping <audio> WAV keep-alive element anchored ONLY while
 *    procedural/Web-Audio-only tracks are actively playing (so iOS Control Center / lock-screen
 *    Media Session remains attached cleanly without routing master mix through
 *    MediaStreamAudioDestinationNode, which would add variable buffering latency to narration sync).
 *
 * Note: Real iOS hardware lock-screen behavior must still be verified on physical iPhone/iPad.
 */

// 4.0 s 8kHz mono 8-bit silent WAV (valid RIFF header + 0x80 mid-rail unsigned PCM samples)
// Long 4 s buffer avoids high-frequency loop restarts; ONLY used on iOS/iPadOS WebKit (never
// on Android Chrome where a concurrent looping <audio> causes AudioTrack resampler jitter).
let cachedSilentWavUri: string | null = null;

function getSilentKeepAliveWavUri(): string {
  if (cachedSilentWavUri !== null) return cachedSilentWavUri;
  if (typeof btoa !== 'function') {
    cachedSilentWavUri = '';
    return '';
  }
  const sampleCount = 32000; // 4.0 s @ 8 kHz
  const totalBytes = 44 + sampleCount;
  const buf = new Uint8Array(totalBytes);
  const view = new DataView(buf.buffer);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) buf[off + i] = s.charCodeAt(i);
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + sampleCount, true);
  writeStr(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  writeStr(36, 'data');
  view.setUint32(40, sampleCount, true);
  buf.fill(0x80, 44);
  const chunks: string[] = [];
  for (let i = 0; i < buf.length; i += 4096) {
    chunks.push(String.fromCharCode(...buf.subarray(i, Math.min(i + 4096, buf.length))));
  }
  cachedSilentWavUri = `data:audio/wav;base64,${btoa(chunks.join(''))}`;
  return cachedSilentWavUri;
}

function isIOSWebKitPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return false;
  return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

let keepAliveEl: HTMLAudioElement | null = null;

function ensureKeepAliveEl(): HTMLAudioElement | null {
  if (typeof document === 'undefined' || !isIOSWebKitPlatform()) return null;
  const uri = getSilentKeepAliveWavUri();
  if (!uri) return null;
  if (keepAliveEl) return keepAliveEl;
  try {
    const el = document.createElement('audio');
    el.src = uri;
    el.loop = true;
    el.volume = 0.001;
    el.setAttribute('playsinline', 'true');
    el.setAttribute('aria-hidden', 'true');
    keepAliveEl = el;
    return el;
  } catch {
    return null;
  }
}

export function setWebAudioSessionPlaybackMode(active: boolean): {
  audioSessionSupported: boolean;
  keepAliveActive: boolean;
} {
  let audioSessionSupported = false;
  if (typeof navigator !== 'undefined') {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession && typeof nav.audioSession === 'object') {
      audioSessionSupported = true;
      try {
        nav.audioSession.type = active ? 'playback' : 'ambient';
      } catch {
        // Ignore read-only implementations
      }
    }
  }

  let keepAliveActive = false;
  const el = ensureKeepAliveEl();
  if (el) {
    try {
      if (active) {
        const p = el.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
        keepAliveActive = true;
      } else {
        el.pause();
      }
    } catch {
      // Autoplay/DOM test env fallback
    }
  }
  return { audioSessionSupported, keepAliveActive };
}
