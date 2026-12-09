/**
 * Shared client availability guard for optional backend `/api/music/*` Edge endpoints.
 * Ensures that if a static-only preview or un-migrated host returns 404/405 for `/api/music/*`,
 * callers gracefully remain on built-in local catalog/storage without repeating 404 console noise.
 */

let apiUnavailableForSession = false;

export function isMusicApiUnavailable(): boolean {
  return apiUnavailableForSession;
}

export function markMusicApiStatus(status: number): void {
  if (status === 404 || status === 405) {
    apiUnavailableForSession = true;
  } else if (status >= 200 && status < 300) {
    apiUnavailableForSession = false;
  }
}

export function resetMusicApiStatusForTest(): void {
  apiUnavailableForSession = false;
}
