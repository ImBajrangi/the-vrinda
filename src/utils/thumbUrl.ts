/**
 * Resolves pre-generated 240px crisp WebP thumbnail paths for compact UI slots
 * so full-resolution gallery posters stay reserved for hero showcase and lightbox views.
 */
export function toThumbAssetUrl(src: string): string {
  return src.replace(/^(\/assets\/(?:darshan|temples|saints)\/)([^/]+\.webp)$/, '$1thumbs/$2');
}
