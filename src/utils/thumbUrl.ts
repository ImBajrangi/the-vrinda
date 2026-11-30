/**
 * Resolves pre-generated 240px crisp WebP thumbnail paths for compact UI slots
 * so full-resolution gallery posters stay reserved for hero showcase and lightbox views.
 */
export function toThumbAssetUrl(src: string): string {
  return src.replace(/^(\/assets\/(?:darshan|temples|saints)\/)([^/]+\.webp)$/, '$1thumbs/$2');
}

/**
 * Strips any /thumbs/ segment to guarantee full high-resolution WebP asset URLs
 * for full-screen Darshan lightbox and hero viewing.
 */
export function toFullAssetUrl(src: string): string {
  return src.replace(/^(\/assets\/(?:darshan|temples|saints)\/)thumbs\/([^/]+\.webp)$/, '$1$2');
}
