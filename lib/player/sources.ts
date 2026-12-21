export type StreamSource = "anipm" | "megaplay";
export type IdProvider = "ani" | "mal";

export const ANIPM_ORIGIN = "https://ani.pm";

export const ANIPM_FAILOVER_CODES = new Set([
  "title-not-found",
  "episode-not-found",
  "media-unavailable",
  "rate-limited",
  "app-suspended",
  "adult-not-enabled",
]);

export interface BuildEmbedUrlOptions {
  source: StreamSource;
  provider: IdProvider;
  baseId: string | number;
  episode: string | number;
  language: "sub" | "dub";
  startSeconds?: number;
}

/**
 * Builds the embed URL for the selected streaming source.
 * Keeps Wave in control of episode navigation and SFW filtering for ani.pm.
 */
export function buildEmbedUrl(opts: BuildEmbedUrlOptions): string {
  if (opts.source === "anipm") {
    const params = new URLSearchParams({
      autoplay: "1",
      autonext: "0",
      episodes: "0",
      adult: "0",
      color: "ff003c",
    });

    if (opts.startSeconds && opts.startSeconds >= 5) {
      params.set("start", String(Math.floor(opts.startSeconds)));
    }

    const anipmKey = process.env.NEXT_PUBLIC_ANIPM_KEY;
    if (anipmKey) {
      params.set("key", anipmKey);
    }

    return `${ANIPM_ORIGIN}/embed/${opts.provider}/${opts.baseId}/${opts.episode}/${opts.language}?${params.toString()}`;
  }

  return `https://megaplay.buzz/stream/${opts.provider}/${opts.baseId}/${opts.episode}/${opts.language}?autoPlay=1`;
}
