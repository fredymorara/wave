const TMDB_IMAGE_RE = /^(https:\/\/image\.tmdb\.org\/t\/p\/)(?:w\d+|original)(\/.+)$/;

const TMDB_SIZE_TIERS = {
  logo: [
    { size: "w185", width: 185 },
    { size: "w300", width: 300 },
    { size: "w500", width: 500 },
  ],
  backdrop: [
    { size: "w300", width: 300 },
    { size: "w780", width: 780 },
    { size: "w1280", width: 1280 },
  ],
} as const;

/**
 * Rewrites a TMDB image URL to a specific native size tier.
 * Non-TMDB URLs are returned unchanged.
 */
export function getTmdbSizedUrl(url: string, size: string): string {
  const match = TMDB_IMAGE_RE.exec(url);
  if (!match) return url;
  return `${match[1]}${size}${match[2]}`;
}

/**
 * Builds a responsive `srcSet` using TMDB's native free CDN size variants.
 * Returns `undefined` for non-TMDB URLs so upstream hosts remain untouched.
 */
export function getTmdbSrcSet(
  url: string | null | undefined,
  kind: keyof typeof TMDB_SIZE_TIERS
): string | undefined {
  if (!url) return undefined;
  const match = TMDB_IMAGE_RE.exec(url);
  if (!match) return undefined;

  return TMDB_SIZE_TIERS[kind]
    .map(({ size, width }) => `${match[1]}${size}${match[2]} ${width}w`)
    .join(", ");
}
