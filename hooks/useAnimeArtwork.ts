"use client";

import { useQuery } from "@tanstack/react-query";

export interface AnimeArtwork {
  logoUrl: string | null;
  backdropUrl: string | null;
}

interface UseAnimeArtworkOptions {
  anilistId?: number | null;
  malId?: number | null;
  title?: string | null;
  format?: string | null;
  enabled?: boolean;
}

const POSITIVE_STALE_MS = 1000 * 60 * 60 * 24; // 24 hours
const NEGATIVE_STALE_MS = 1000 * 60 * 5; // 5 minutes (matches route s-maxage=300)

export function useAnimeArtwork({
  anilistId,
  malId,
  title,
  format,
  enabled = true,
}: UseAnimeArtworkOptions) {
  const canQuery = enabled && Boolean(anilistId || malId || title);

  const query = useQuery<AnimeArtwork>({
    queryKey: ["anime-artwork-en3", anilistId ?? null, malId ?? null, title ?? null],
    enabled: canQuery,
    staleTime: (q) => {
      const data = q.state.data;
      return data?.logoUrl || data?.backdropUrl
        ? POSITIVE_STALE_MS
        : NEGATIVE_STALE_MS;
    },
    gcTime: POSITIVE_STALE_MS,
    retry: 1,
    queryFn: async () => {
      const params = new URLSearchParams();
      if (anilistId) params.set("anilistId", String(anilistId));
      if (malId) params.set("malId", String(malId));
      if (title) params.set("title", title);
      if (format) params.set("format", format);
      params.set("v", "en3");
      const res = await fetch(`/api/anime/logo?${params.toString()}`);
      if (!res.ok) {
        throw new Error(`Artwork lookup failed (${res.status})`);
      }
      const data = (await res.json()) as Partial<AnimeArtwork>;
      return {
        logoUrl: data.logoUrl ?? null,
        backdropUrl: data.backdropUrl ?? null,
      };
    },
  });

  return {
    logoUrl: query.data?.logoUrl ?? null,
    backdropUrl: query.data?.backdropUrl ?? null,
    isPending: canQuery && query.isPending,
  };
}
