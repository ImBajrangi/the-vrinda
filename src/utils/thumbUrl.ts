/**
 * Resolves pre-generated crisp WebP thumbnail paths for compact UI slots & variation strips
 * across both static `/assets/*` and Cloudflare R2 `/media/darshan/*` plates.
 */
export function toThumbAssetUrl(src: string): string {
  if (!src) return src;
  return src.replace(
    /^(\/(?:assets\/(?:darshan|temples|saints)|media\/darshan)\/)([^/]+\.webp)$/,
    '$1thumbs/$2'
  );
}

/**
 * Strips any `/thumbs/` segment to guarantee full high-resolution WebP asset URLs
 * for full-screen Darshan lightbox, Google Discover OG tags, and hero viewing.
 */
export function toFullAssetUrl(src: string): string {
  if (!src) return src;
  return src.replace(
    /^(\/(?:assets\/(?:darshan|temples|saints)|media\/darshan)\/)thumbs\/([^/]+\.webp)$/,
    '$1$2'
  );
}
