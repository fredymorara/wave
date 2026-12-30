import { jikanApi } from "./jikan";
import { getSearchCandidates } from "@/lib/utils/searchNormalize";

const ANILIST_API_URL = "https://graphql.anilist.co";

export interface AniListAnime {
  id: number;
  idMal: number | null;
  title: {
    english: string | null;
    romaji: string | null;
  };
  bannerImage: string | null;
  coverImage: {
    extraLarge: string;
    large: string;
    color: string | null;
  };
  description: string | null;
  genres: string[];
  isAdult?: boolean;
  episodes: number | null;
  format: string | null;
  status: string | null;
  averageScore: number | null;
  nextAiringEpisode: {
    episode: number;
    airingAt: number;
  } | null;
  seasonYear: number | null;
  startDate?: {
    year?: number | null;
    month?: number | null;
    day?: number | null;
  } | null;
  recommendations?: AniListAnime[];
  relations?: (AniListAnime & { relationType: string })[];
  logoUrl?: string | null;
  backdropUrl?: string | null;
}

export interface AnimeSeasonItem {
  id: number;
  idMal: number | null;
  title: {
    english: string | null;
    romaji: string | null;
  };
  coverImage: {
    extraLarge: string;
    large: string;
    color: string | null;
  };
  format: string | null;
  status: string | null;
  episodes: number | null;
  seasonYear: number | null;
  startDate?: {
    year?: number | null;
    month?: number | null;
    day?: number | null;
  } | null;
}

const SEASON_RELATION_TYPES = new Set(["PREQUEL", "SEQUEL"]);
const SEASON_FORMATS = new Set(["TV", "TV_SHORT", "ONA", "OVA", "MOVIE", "SPECIAL"]);

const SEASON_NODE_FIELDS = `
  id
  idMal
  type
  isAdult
  title {
    english
    romaji
  }
  coverImage {
    extraLarge
    large
    color
  }
  genres
  format
  status
  episodes
  seasonYear
  startDate {
    year
    month
    day
  }
`;

function toSeasonItem(anime: AniListAnime): AnimeSeasonItem {
  return {
    id: anime.id,
    idMal: anime.idMal ?? null,
    title: {
      english: anime.title?.english ?? null,
      romaji: anime.title?.romaji ?? null,
    },
    coverImage: {
      extraLarge: anime.coverImage?.extraLarge || "",
      large: anime.coverImage?.large || "",
      color: anime.coverImage?.color ?? null,
    },
    format: anime.format ?? null,
    status: anime.status ?? null,
    episodes: anime.episodes ?? null,
    seasonYear: anime.seasonYear ?? null,
    startDate: anime.startDate ?? null,
  };
}

function isValidSeasonNode(node?: (AniListAnime & { type?: string; relationType?: string }) | null): boolean {
  if (!node) return false;
  if (!(node.idMal || node.id)) return false;
  if (!isSafeAnime(node)) return false;
  if (node.type === "MANGA") return false;
  if (node.format && !SEASON_FORMATS.has(node.format)) return false;
  return true;
}

function getSeasonSortKey(item: AnimeSeasonItem): number {
  const year = item.startDate?.year ?? item.seasonYear ?? 9999;
  const month = item.startDate?.month ?? 12;
  const day = item.startDate?.day ?? 31;
  return year * 10000 + month * 100 + day;
}

function mergeSeasonItem(existing: AnimeSeasonItem, incoming: AnimeSeasonItem): AnimeSeasonItem {
  return {
    id: existing.id || incoming.id,
    idMal: existing.idMal ?? incoming.idMal ?? null,
    title: {
      english: existing.title.english || incoming.title.english,
      romaji: existing.title.romaji || incoming.title.romaji,
    },
    coverImage: {
      extraLarge: existing.coverImage.extraLarge || incoming.coverImage.extraLarge,
      large: existing.coverImage.large || incoming.coverImage.large,
      color: existing.coverImage.color || incoming.coverImage.color,
    },
    format: existing.format || incoming.format,
    status: existing.status || incoming.status,
    episodes: existing.episodes ?? incoming.episodes ?? null,
    seasonYear: existing.seasonYear ?? incoming.seasonYear ?? null,
    startDate: existing.startDate?.year ? existing.startDate : (incoming.startDate?.year ? incoming.startDate : existing.startDate ?? incoming.startDate),
  };
}

function dedupeAndSortSeasons(items: AnimeSeasonItem[]): AnimeSeasonItem[] {
  const byKey = new Map<number, AnimeSeasonItem>();
  for (const item of items) {
    const key = item.idMal ?? item.id;
    const prev = byKey.get(key);
    if (prev) {
      byKey.set(key, mergeSeasonItem(prev, item));
    } else {
      byKey.set(key, item);
    }
  }
  return Array.from(byKey.values()).sort((a, b) => {
    const diff = getSeasonSortKey(a) - getSeasonSortKey(b);
    if (diff !== 0) return diff;
    return a.id - b.id;
  });
}

export function getDirectSeasonSeeds(anime: AniListAnime): AnimeSeasonItem[] {
  const seeds: AnimeSeasonItem[] = [toSeasonItem(anime)];
  for (const rel of anime.relations || []) {
    if (!SEASON_RELATION_TYPES.has(rel.relationType)) continue;
    if (!isValidSeasonNode(rel as AniListAnime & { type?: string; relationType?: string })) continue;
    seeds.push(toSeasonItem(rel));
  }
  return dedupeAndSortSeasons(seeds);
}

export function isSafeAnime(anime?: AniListAnime | null): boolean {
  if (!anime) return false;
  if (anime.isAdult) return false;

  const genres = anime.genres || [];
  for (const g of genres) {
    const lower = g.toLowerCase();
    if (lower === "hentai" || lower === "erotica") {
      return false;
    }
  }

  const title = (anime.title?.english || anime.title?.romaji || "").toLowerCase();
  if (title.includes("hentai")) return false;

  return true;
}

function normalizeFranchiseKey(title?: string | null): string | null {
  if (!title) return null;
  const cleaned = title
    .toLowerCase()
    .replace(/\s*(?::|\-|–|—)?\s*(?:the\s+)?(?:final\s+season|season\s+\d+|\d+(?:st|nd|rd|th)\s+season|part\s+\d+|cour\s+\d+|chapter\s+\d+)\b.*$/i, "")
    .replace(/\s+(?:ii|iii|iv|v|vi|vii|viii|ix|x|\d+)\s*$/i, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length >= 3 ? cleaned : null;
}

export function dedupeHeroAnime(list: AniListAnime[]): AniListAnime[] {
  const seenMalIds = new Set<number>();
  const seenAniIds = new Set<number>();
  const seenFranchises = new Set<string>();
  const result: AniListAnime[] = [];

  for (const anime of list) {
    if (!anime) continue;

    if (anime.idMal && seenMalIds.has(anime.idMal)) continue;
    if (anime.id && seenAniIds.has(anime.id)) continue;

    const engKey = normalizeFranchiseKey(anime.title?.english);
    const romKey = normalizeFranchiseKey(anime.title?.romaji);

    if ((engKey && seenFranchises.has(engKey)) || (romKey && seenFranchises.has(romKey))) {
      continue;
    }

    if (anime.idMal) seenMalIds.add(anime.idMal);
    if (anime.id) seenAniIds.add(anime.id);
    if (engKey) seenFranchises.add(engKey);
    if (romKey) seenFranchises.add(romKey);

    result.push(anime);
  }

  return result;
}

const MEDIA_FIELDS = `
  id
  idMal
  type
  isAdult
  title {
    english
    romaji
  }
  bannerImage
  coverImage {
    extraLarge
    large
    color
  }
  description
  genres
  episodes
  format
  status
  averageScore
  nextAiringEpisode {
    episode
    airingAt
  }
  seasonYear
  startDate {
    year
    month
    day
  }
`;

// Circuit breaker state to prevent spamming AniList when disabled/down
let circuitOpenUntil = 0;
const CIRCUIT_BREAKER_DURATION_MS = 90 * 1000; // 90 seconds

const ANILIST_HEADERS: Record<string, string> = {
  "Content-Type": "application/json",
  "Accept": "application/json",
  "Origin": "https://anilist.co",
  "Referer": "https://anilist.co/",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
};

function isAniListCircuitOpen(): boolean {
  return Date.now() < circuitOpenUntil;
}

function tripAniListCircuit(reason: string) {
  circuitOpenUntil = Date.now() + CIRCUIT_BREAKER_DURATION_MS;
  console.warn(`[AniList Circuit Breaker] Tripped for 90s (${reason}). Falling back to Jikan API.`);
}

async function fetchAniList<T>(query: string, variables: Record<string, string | number | boolean | number[]> = {}): Promise<T> {
  if (isAniListCircuitOpen()) {
    throw new Error("AniList circuit breaker is open (service unavailable)");
  }

  const isClient = typeof window !== "undefined";

  const url = ANILIST_API_URL;
  const headers = isClient
    ? { "Content-Type": "application/json", "Accept": "application/json" }
    : ANILIST_HEADERS;
  const requestOptions: RequestInit = {
    method: "POST",
    headers,
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(8_000),
  };
  const fetchProxy = () =>
    fetch("/api/anilist", {
      ...requestOptions,
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      signal: AbortSignal.timeout(8_000),
    });

  let response: Response;
  try {
    response = await fetch(url, requestOptions);
  } catch (err: unknown) {
    if (!isClient) {
      tripAniListCircuit(err instanceof Error ? err.message : "Network error");
      throw err;
    }

    try {
      response = await fetchProxy();
    } catch (proxyError: unknown) {
      tripAniListCircuit(proxyError instanceof Error ? proxyError.message : "Network error");
      throw proxyError;
    }
  }

  if (isClient && (response.status === 403 || response.status === 429 || response.status >= 500)) {
    try {
      response = await fetchProxy();
    } catch (proxyError: unknown) {
      tripAniListCircuit(proxyError instanceof Error ? proxyError.message : "Proxy network error");
      throw proxyError;
    }
  }

  if (!response.ok) {
    if (response.status === 429) {
      tripAniListCircuit("Rate limited (429)");
      throw new Error("AniList API rate limit exceeded");
    }

    if (response.status === 403 || response.status >= 500) {
      tripAniListCircuit(`Status ${response.status}`);
    }
    throw new Error(`Failed to fetch AniList data (status: ${response.status})`);
  }

  const json = (await response.json()) as {
    data?: T;
    errors?: { status?: number; message?: string }[];
  };
  if (json.errors && json.errors.length > 0) {
    if (json.errors.some((e) => e.status === 403 || e.message?.includes("disabled"))) {
      tripAniListCircuit("AniList API disabled upstream");
    }
    throw new Error(json.errors[0].message);
  }
  return json.data as T;
}

async function fetchDbFallback<T>(params: Record<string, string | number>): Promise<T | null> {
  try {
    let baseUrl = "";
    if (typeof window !== "undefined") {
      baseUrl = window.location.origin;
    } else if (process.env.NEXT_PUBLIC_SITE_URL) {
      baseUrl = process.env.NEXT_PUBLIC_SITE_URL;
    } else if (process.env.BETTER_AUTH_URL) {
      baseUrl = process.env.BETTER_AUTH_URL;
    } else if (process.env.VERCEL_URL) {
      baseUrl = `https://${process.env.VERCEL_URL}`;
    } else {
      baseUrl = "http://localhost:3000";
    }

    const url = new URL("/api/anime/db-fallback", baseUrl);
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, String(v)));

    const res = await fetch(url.toString(), {
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    return await res.json() as T;
  } catch (e) {
    console.warn("[DB Fallback API] Request failed:", e);
    return null;
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function writeThroughCache(_anime: AniListAnime | AniListAnime[]): void {
  // Disabled on client to eliminate hundreds of thousands of redundant Vercel function invocations and Neon DB writes
  return;
}

export const anilistApi = {
  getTrending: async (limit = 15, page = 1): Promise<AniListAnime[]> => {
    // 1. Tier 1: AniList
    if (!isAniListCircuitOpen()) {
      try {
        const query = `
          query($limit: Int, $page: Int) {
            Page(page: $page, perPage: $limit) {
              media(sort: TRENDING_DESC, type: ANIME, isAdult: false, genre_not_in: ["Hentai"]) {
                ${MEDIA_FIELDS}
              }
            }
          }
        `;
        const data = await fetchAniList<{ Page: { media: AniListAnime[] } }>(query, { limit, page });
        const media = data.Page.media.filter(a => a.idMal && isSafeAnime(a));
        if (media.length > 0) {
          writeThroughCache(media);
          return media;
        }
      } catch (err) {
        console.warn("[AniList getTrending] Failed, using Jikan fallback:", err);
      }
    }

    // 2. Tier 2: Jikan Fallback
    try {
      const jikanData = await jikanApi.getTrending(limit, page);
      if (jikanData && jikanData.length > 0) {
        writeThroughCache(jikanData);
        return jikanData;
      }
    } catch (jikanErr) {
      console.warn("[Jikan getTrending] Failed:", jikanErr);
    }

    // 3. Tier 3: Local Neon DB Fallback
    const dbData = await fetchDbFallback<{ media: AniListAnime[] }>({ action: "trending", limit });
    return dbData?.media || [];
  },

  getPopular: async (limit = 15): Promise<AniListAnime[]> => {
    // 1. Tier 1: AniList
    if (!isAniListCircuitOpen()) {
      try {
        const query = `
          query($limit: Int) {
            Page(page: 1, perPage: $limit) {
              media(sort: POPULARITY_DESC, type: ANIME, isAdult: false, genre_not_in: ["Hentai"]) {
                ${MEDIA_FIELDS}
              }
            }
          }
        `;
        const data = await fetchAniList<{ Page: { media: AniListAnime[] } }>(query, { limit });
        const media = data.Page.media.filter(a => a.idMal && isSafeAnime(a));
        if (media.length > 0) {
          writeThroughCache(media);
          return media;
        }
      } catch (err) {
        console.warn("[AniList getPopular] Failed, using Jikan fallback:", err);
      }
    }

    // 2. Tier 2: Jikan Fallback
    try {
      const jikanData = await jikanApi.getPopular(limit);
      if (jikanData && jikanData.length > 0) {
        writeThroughCache(jikanData);
        return jikanData;
      }
    } catch (jikanErr) {
      console.warn("[Jikan getPopular] Failed:", jikanErr);
    }

    // 3. Tier 3: Local Neon DB Fallback
    const dbData = await fetchDbFallback<{ media: AniListAnime[] }>({ action: "popular", limit });
    return dbData?.media || [];
  },

  getRecentReleases: async (limit = 20): Promise<AniListAnime[]> => {
    // 1. Tier 1: AniList
    if (!isAniListCircuitOpen()) {
      try {
        const currentTime = Math.floor(Date.now() / 1000);
        const query = `
          query($limit: Int, $time: Int) {
            Page(page: 1, perPage: $limit) {
              airingSchedules(airingAt_lesser: $time, sort: TIME_DESC) {
                media {
                  ${MEDIA_FIELDS}
                }
              }
            }
          }
        `;
        const data = await fetchAniList<{ Page: { airingSchedules: { media: AniListAnime }[] } }>(query, { limit, time: currentTime });
        
        const uniqueMedia = new Map<number, AniListAnime>();
        data.Page.airingSchedules.forEach(schedule => {
          if (schedule.media && schedule.media.idMal && isSafeAnime(schedule.media) && !uniqueMedia.has(schedule.media.idMal)) {
            uniqueMedia.set(schedule.media.idMal, schedule.media);
          }
        });
        const media = Array.from(uniqueMedia.values());
        if (media.length > 0) {
          writeThroughCache(media);
          return media;
        }
      } catch (err) {
        console.warn("[AniList getRecentReleases] Failed, using Jikan fallback:", err);
      }
    }

    // 2. Tier 2: Jikan Fallback
    try {
      const jikanData = await jikanApi.getRecentReleases(limit);
      if (jikanData && jikanData.length > 0) {
        writeThroughCache(jikanData);
        return jikanData;
      }
    } catch (jikanErr) {
      console.warn("[Jikan getRecentReleases] Failed:", jikanErr);
    }

    // 3. Tier 3: Local Neon DB Fallback
    const dbData = await fetchDbFallback<{ media: AniListAnime[] }>({ action: "trending", limit });
    return dbData?.media || [];
  },

  getTopThisWeek: async (limit = 9): Promise<AniListAnime[]> => {
    // 1. Tier 1: AniList
    if (!isAniListCircuitOpen()) {
      try {
        const query = `
          query($limit: Int) {
            Page(page: 1, perPage: $limit) {
              media(status: RELEASING, type: ANIME, sort: TRENDING_DESC, isAdult: false, genre_not_in: ["Hentai"], format: TV) {
                ${MEDIA_FIELDS}
              }
            }
          }
        `;
        const data = await fetchAniList<{ Page: { media: AniListAnime[] } }>(query, { limit });
        const media = data.Page.media.filter(a => a.idMal && isSafeAnime(a));
        if (media.length > 0) {
          writeThroughCache(media);
          return media;
        }
      } catch (err) {
        console.warn("[AniList getTopThisWeek] Failed, using Jikan fallback:", err);
      }
    }

    // 2. Tier 2: Jikan Fallback
    try {
      const jikanData = await jikanApi.getTopThisWeek(limit);
      if (jikanData && jikanData.length > 0) {
        writeThroughCache(jikanData);
        return jikanData;
      }
    } catch (jikanErr) {
      console.warn("[Jikan getTopThisWeek] Failed:", jikanErr);
    }

    // 3. Tier 3: Local Neon DB Fallback
    const dbData = await fetchDbFallback<{ media: AniListAnime[] }>({ action: "popular", limit });
    return dbData?.media || [];
  },

  getAiringSchedule: async (limit = 15): Promise<AniListAnime[]> => {
    // 1. Tier 1: AniList
    if (!isAniListCircuitOpen()) {
      try {
        const currentTime = Math.floor(Date.now() / 1000);
        const query = `
          query($limit: Int, $time: Int) {
            Page(page: 1, perPage: $limit) {
              airingSchedules(airingAt_greater: $time, sort: TIME) {
                media {
                  ${MEDIA_FIELDS}
                }
              }
            }
          }
        `;
        const data = await fetchAniList<{ Page: { airingSchedules: { media: AniListAnime }[] } }>(query, { limit, time: currentTime });
        
        const uniqueMedia = new Map<number, AniListAnime>();
        data.Page.airingSchedules.forEach(schedule => {
          if (schedule.media && schedule.media.idMal && isSafeAnime(schedule.media) && !uniqueMedia.has(schedule.media.idMal)) {
            uniqueMedia.set(schedule.media.idMal, schedule.media);
          }
        });
        const media = Array.from(uniqueMedia.values());
        if (media.length > 0) {
          writeThroughCache(media);
          return media;
        }
      } catch (err) {
        console.warn("[AniList getAiringSchedule] Failed, using Jikan fallback:", err);
      }
    }

    // 2. Tier 2: Jikan Fallback
    try {
      const jikanData = await jikanApi.getAiringSchedule(limit);
      if (jikanData && jikanData.length > 0) {
        writeThroughCache(jikanData);
        return jikanData;
      }
    } catch (jikanErr) {
      console.warn("[Jikan getAiringSchedule] Failed:", jikanErr);
    }

    // 3. Tier 3: Local Neon DB Fallback
    const dbData = await fetchDbFallback<{ media: AniListAnime[] }>({ action: "trending", limit });
    return dbData?.media || [];
  },

  searchAnime: async (
    search: string,
    filters?: { genre?: string; year?: number; format?: string; sort?: string; score?: number; status?: string },
    limit = 20
  ): Promise<AniListAnime[]> => {
    if (search && search.toLowerCase().includes("hentai")) {
      return [];
    }

    if (!isAniListCircuitOpen()) {
      try {
        const candidates = search && search.trim().length > 0 ? getSearchCandidates(search) : [search];
        let sort = filters?.sort ? filters.sort : (search ? "SEARCH_MATCH" : "TRENDING_DESC");
        if (sort === "SEARCH_MATCH" && (!search || search.trim().length === 0)) {
          sort = "TRENDING_DESC";
        }
        const query = `
          query($search: String, $limit: Int, $genre: String, $seasonYear: Int, $format: MediaFormat, $status: MediaStatus, $averageScore_greater: Int) {
            Page(page: 1, perPage: $limit) {
              media(
                search: $search, 
                type: ANIME, 
                genre: $genre,
                seasonYear: $seasonYear,
                format: $format,
                status: $status,
                averageScore_greater: $averageScore_greater,
                sort: [${sort}], 
                isAdult: false,
                genre_not_in: ["Hentai"]
              ) {
                ${MEDIA_FIELDS}
              }
            }
          }
        `;
        
        const mergedResults: AniListAnime[] = [];
        const seenIds = new Set<number>();

        for (const candidate of candidates) {
          const variables: Record<string, string | number> = { limit };
          if (candidate && candidate.trim().length > 0) variables.search = candidate;
          if (filters?.genre && filters.genre !== "Any") variables.genre = filters.genre;
          if (filters?.year && filters.year > 0) variables.seasonYear = filters.year;
          if (filters?.format && filters.format !== "Any") variables.format = filters.format;
          if (filters?.status && filters.status !== "Any") variables.status = filters.status;
          if (filters?.score && filters.score > 0) variables.averageScore_greater = filters.score;

          try {
            const data = await fetchAniList<{ Page: { media: AniListAnime[] } }>(query, variables);
            const batch = data.Page.media.filter((a) => a.idMal && isSafeAnime(a));
            for (const item of batch) {
              if (item.idMal && !seenIds.has(item.idMal)) {
                seenIds.add(item.idMal);
                mergedResults.push(item);
              }
            }
          } catch (e) {
            console.warn(`[AniList candidate query failed for "${candidate}"]:`, e);
          }

          // If we returned fewer than 3 results, continue loop to secondary query and merge
          if (mergedResults.length >= 3) {
            break;
          }
        }

        if (mergedResults.length > 0) {
          writeThroughCache(mergedResults);
          return mergedResults.slice(0, limit);
        }
      } catch (err) {
        console.warn("[AniList searchAnime] Failed, using Jikan fallback:", err);
      }
    }

    // 2. Tier 2: Jikan Fallback
    try {
      const jikanData = await jikanApi.searchAnime(search, filters, limit);
      if (jikanData && jikanData.length > 0) {
        writeThroughCache(jikanData);
        return jikanData;
      }
    } catch (jikanErr) {
      console.warn("[Jikan searchAnime] Failed:", jikanErr);
    }

    // 3. Tier 3: Local Neon DB Fallback
    const dbData = await fetchDbFallback<{ media: AniListAnime[] }>({
      action: search ? "search" : "popular",
      q: search || "",
      limit,
    });
    return dbData?.media || [];
  },

  searchAnimePaginated: async (
    search: string,
    filters?: { genre?: string; year?: number; format?: string; sort?: string; score?: number; status?: string },
    limit = 20,
    page = 1
  ): Promise<{ media: AniListAnime[], hasNextPage: boolean }> => {
    if (search && search.toLowerCase().includes("hentai")) {
      return { media: [], hasNextPage: false };
    }

    if (!isAniListCircuitOpen()) {
      try {
        const candidates = search && search.trim().length > 0 ? getSearchCandidates(search) : [search];
        let sort = filters?.sort ? filters.sort : (search ? "SEARCH_MATCH" : "TRENDING_DESC");
        if (sort === "SEARCH_MATCH" && (!search || search.trim().length === 0)) {
          sort = "TRENDING_DESC";
        }
        const query = `
          query($search: String, $limit: Int, $page: Int, $genre: String, $seasonYear: Int, $format: MediaFormat, $status: MediaStatus, $averageScore_greater: Int) {
            Page(page: $page, perPage: $limit) {
              pageInfo {
                hasNextPage
              }
              media(
                search: $search, 
                type: ANIME, 
                genre: $genre,
                seasonYear: $seasonYear,
                format: $format,
                status: $status,
                averageScore_greater: $averageScore_greater,
                sort: [${sort}], 
                isAdult: false,
                genre_not_in: ["Hentai"]
              ) {
                ${MEDIA_FIELDS}
              }
            }
          }
        `;
        
        const mergedResults: AniListAnime[] = [];
        const seenIds = new Set<number>();
        let hasNextPage = false;

        for (const candidate of candidates) {
          const variables: Record<string, string | number> = { limit, page };
          if (candidate && candidate.trim().length > 0) variables.search = candidate;
          if (filters?.genre && filters.genre !== "Any") variables.genre = filters.genre;
          if (filters?.year && filters.year > 0) variables.seasonYear = filters.year;
          if (filters?.format && filters.format !== "Any") variables.format = filters.format;
          if (filters?.status && filters.status !== "Any") variables.status = filters.status;
          if (filters?.score && filters.score > 0) variables.averageScore_greater = filters.score;

          try {
            const data = await fetchAniList<{ Page: { pageInfo: { hasNextPage: boolean }, media: AniListAnime[] } }>(query, variables);
            hasNextPage = hasNextPage || data.Page.pageInfo.hasNextPage;
            const batch = data.Page.media.filter((a) => a.idMal && isSafeAnime(a));
            for (const item of batch) {
              if (item.idMal && !seenIds.has(item.idMal)) {
                seenIds.add(item.idMal);
                mergedResults.push(item);
              }
            }
          } catch (e) {
            console.warn(`[AniList paginated candidate query failed for "${candidate}"]:`, e);
          }

          if (page > 1 || mergedResults.length >= 3) {
            break;
          }
        }

        if (mergedResults.length > 0 || page > 1) {
          writeThroughCache(mergedResults);
          return {
            media: mergedResults.slice(0, limit),
            hasNextPage
          };
        }
      } catch (err) {
        console.warn("[AniList searchAnimePaginated] Failed, using Jikan fallback:", err);
      }
    }

    // 2. Tier 2: Jikan Fallback
    try {
      const jikanData = await jikanApi.searchAnimePaginated(search, filters, limit, page);
      if (jikanData && jikanData.media && jikanData.media.length > 0) {
        writeThroughCache(jikanData.media);
        return jikanData;
      }
    } catch (jikanErr) {
      console.warn("[Jikan searchAnimePaginated] Failed:", jikanErr);
    }

    // 3. Tier 3: Local Neon DB Fallback
    const dbData = await fetchDbFallback<{ media: AniListAnime[] }>({
      action: search ? "search" : "popular",
      q: search || "",
      limit,
    });
    return {
      media: dbData?.media || [],
      hasNextPage: false,
    };
  },

  getAnimeDetails: async (idOrMalId: number | string): Promise<AniListAnime & { recommendations?: AniListAnime[], relations?: (AniListAnime & { relationType: string })[] }> => {
    // 1. Tier 1: AniList
    if (!isAniListCircuitOpen()) {
      try {
        const numId = Number(idOrMalId);
        
        const buildQuery = (isMal: boolean) => `
          query($id: Int) {
            Media(${isMal ? "idMal: $id" : "id: $id"}, type: ANIME, isAdult: false) {
              ${MEDIA_FIELDS}
              recommendations(perPage: 10, sort: RATING_DESC) {
                nodes {
                  mediaRecommendation {
                    ${MEDIA_FIELDS}
                  }
                }
              }
              relations {
                edges {
                  relationType
                  node {
                    ${MEDIA_FIELDS}
                  }
                }
              }
            }
          }
        `;

        type DetailResponse = { 
          Media: AniListAnime & { 
            recommendations?: { nodes: { mediaRecommendation: AniListAnime }[] }, 
            relations?: { edges: { relationType: string, node: AniListAnime & { type?: string } }[] } 
          } 
        };

        let data: DetailResponse | null = null;

        // First attempt: try looking up by idMal
        try {
          data = await fetchAniList<DetailResponse>(buildQuery(true), { id: numId });
        } catch {
          // Lookup by idMal failed, will attempt fallback
        }

        // Fallback attempt: if idMal didn't return Media and circuit didn't trip, query by AniList native id
        if (!data?.Media && !isAniListCircuitOpen()) {
          data = await fetchAniList<DetailResponse>(buildQuery(false), { id: numId });
        }

        if (data?.Media) {
          // Block any hentai/adult content immediately
          if (!isSafeAnime(data.Media)) {
            throw new Error("Anime not found (content restricted)");
          }

          const media: AniListAnime & { recommendations?: AniListAnime[], relations?: (AniListAnime & { relationType: string })[] } = {
            ...data.Media,
            recommendations: undefined,
            relations: undefined
          };
          
          // Map recommendations and filter out adult/hentai
          if (data.Media.recommendations?.nodes) {
            media.recommendations = data.Media.recommendations.nodes
              .map((n) => n.mediaRecommendation)
              .filter((r) => r && (r.idMal || r.id) && isSafeAnime(r));
          }
          
          // Map relations, filter OTHER/MANGA/ADULT, sort by startDate
          if (data.Media.relations?.edges) {
            const mappedRelations = data.Media.relations.edges
              .map((edge) => ({
                relationType: edge.relationType,
                ...edge.node
              }))
              .filter((r) => 
                r && 
                (r.idMal || r.id) && 
                isSafeAnime(r) &&
                r.type !== "MANGA" && 
                r.relationType !== "OTHER" &&
                r.relationType !== "CHARACTER"
              );
              
            mappedRelations.sort((a, b) => {
              const dateA = (a.startDate?.year || 9999) * 10000 + (a.startDate?.month || 12) * 100 + (a.startDate?.day || 31);
              const dateB = (b.startDate?.year || 9999) * 10000 + (b.startDate?.month || 12) * 100 + (b.startDate?.day || 31);
              return dateA - dateB;
            });
            
            media.relations = mappedRelations as (AniListAnime & { relationType: string })[];
          }
          
          writeThroughCache(media);
          return media;
        }
      } catch (err) {
        console.warn(`[AniList getAnimeDetails] Failed for ID ${idOrMalId}, using Jikan fallback:`, err);
      }
    }

    // 2. Tier 2: Jikan Fallback
    try {
      const jikanData = await jikanApi.getAnimeDetails(idOrMalId);
      if (jikanData) {
        writeThroughCache(jikanData);
        return jikanData;
      }
    } catch (jikanErr) {
      console.warn(`[Jikan getAnimeDetails] Failed for ID ${idOrMalId}:`, jikanErr);
    }

    // 3. Tier 3: Local Neon DB Fallback
    const dbData = await fetchDbFallback<{ media: AniListAnime }>({
      action: "details",
      id: idOrMalId,
    });
    if (dbData?.media && isSafeAnime(dbData.media)) {
      return dbData.media;
    }

    throw new Error(`Anime not found for ID: ${idOrMalId}`);
  },

  getAnimeTitlesByIds: async (malIds: number[]): Promise<Record<number, string>> => {
    if (!malIds || malIds.length === 0) return {};
    
    if (!isAniListCircuitOpen()) {
      try {
        const query = `
          query($idMal_in: [Int]) {
            Page(page: 1, perPage: 50) {
              media(idMal_in: $idMal_in, type: ANIME, isAdult: false, genre_not_in: ["Hentai"]) {
                idMal
                title {
                  romaji
                  english
                }
              }
            }
          }
        `;
        const data = await fetchAniList<{ Page: { media: { idMal: number, title: { romaji: string, english: string } }[] } }>(query, { idMal_in: malIds });
        
        const titles: Record<number, string> = {};
        if (data?.Page?.media) {
          data.Page.media.forEach(m => {
            if (m.idMal) {
              titles[m.idMal] = m.title.english || m.title.romaji || `Unknown (${m.idMal})`;
            }
          });
          return titles;
        }
      } catch (e) {
        console.warn("[AniList getAnimeTitlesByIds] Failed, using Jikan fallback:", e);
      }
    }
    return jikanApi.getAnimeTitlesByIds(malIds);
  },

  // Batch-fetch full AniListAnime details for multiple MAL IDs in a single request.
  // Use this instead of calling getAnimeDetails() per item (N+1 problem).
  getAnimeDetailsByIds: async (malIds: (string | number)[]): Promise<AniListAnime[]> => {
    if (!malIds || malIds.length === 0) return [];

    const numericIds = [...new Set(malIds.map(Number).filter((n) => Number.isSafeInteger(n) && n > 0))];
    if (numericIds.length === 0) return [];

    const query = `
      query($idMal_in: [Int]) {
        Page(page: 1, perPage: 50) {
          media(idMal_in: $idMal_in, type: ANIME, isAdult: false, genre_not_in: ["Hentai"]) {
            ${MEDIA_FIELDS}
          }
        }
      }
    `;
    const results: AniListAnime[] = [];

    for (let offset = 0; offset < numericIds.length; offset += 50) {
      const idBatch = numericIds.slice(offset, offset + 50);
      let batch: AniListAnime[] | null = null;

      if (!isAniListCircuitOpen()) {
        try {
          const data = await fetchAniList<{ Page: { media: AniListAnime[] } }>(query, { idMal_in: idBatch });
          batch = data?.Page?.media.filter(isSafeAnime) || [];
        } catch (e) {
          console.warn("[AniList getAnimeDetailsByIds] Batch fetch failed, using local cache:", e);
        }
      }

      if (batch !== null) {
        results.push(...batch);
        continue;
      }

      const cachedData = await fetchDbFallback<{ media: AniListAnime[] }>({
        action: "details",
        ids: idBatch.join(","),
      });
      results.push(...(cachedData?.media || []).filter(isSafeAnime));
    }

    return results;
  },

  getAnimeSeasons: async (anime: AniListAnime): Promise<AnimeSeasonItem[]> => {
    const directSeeds = getDirectSeasonSeeds(anime);
    if (directSeeds.length <= 1) {
      return [toSeasonItem(anime)];
    }

    const collected = new Map<number, AnimeSeasonItem>();
    const visited = new Set<number>();
    const queue: number[] = [];

    const addNode = (node: AniListAnime) => {
      const item = toSeasonItem(node);
      const existing = collected.get(item.id);
      collected.set(item.id, existing ? mergeSeasonItem(existing, item) : item);
      if (!visited.has(item.id) && collected.size <= 30) {
        visited.add(item.id);
        queue.push(item.id);
      }
    };

    if (anime.id) {
      visited.add(anime.id);
      collected.set(anime.id, toSeasonItem(anime));
    }
    for (const rel of anime.relations || []) {
      if (!SEASON_RELATION_TYPES.has(rel.relationType)) continue;
      if (!isValidSeasonNode(rel as AniListAnime & { type?: string; relationType?: string })) continue;
      addNode(rel);
    }

    if (!isAniListCircuitOpen() && anime.id && anime.id !== anime.idMal) {
      const MAX_ITERATIONS = 4;
      const MAX_NODES = 30;
      const query = `
        query($ids: [Int]) {
          Page(page: 1, perPage: 50) {
            media(id_in: $ids, type: ANIME, isAdult: false) {
              ${SEASON_NODE_FIELDS}
              relations {
                edges {
                  relationType
                  node {
                    ${SEASON_NODE_FIELDS}
                  }
                }
              }
            }
          }
        }
      `;

      type SeasonChainNode = AniListAnime & {
        type?: string;
        relations?: {
          edges: {
            relationType: string;
            node: AniListAnime & { type?: string };
          }[];
        };
      };

      for (let i = 0; i < MAX_ITERATIONS && queue.length > 0 && collected.size < MAX_NODES; i++) {
        const batchIds = queue.splice(0, queue.length);
        try {
          const data = await fetchAniList<{ Page: { media: SeasonChainNode[] } }>(query, { ids: batchIds });
          for (const mediaNode of data?.Page?.media || []) {
            if (!isValidSeasonNode(mediaNode)) continue;
            const item = toSeasonItem(mediaNode);
            const existing = collected.get(item.id);
            collected.set(item.id, existing ? mergeSeasonItem(existing, item) : item);

            for (const edge of mediaNode.relations?.edges || []) {
              if (!SEASON_RELATION_TYPES.has(edge.relationType)) continue;
              if (!isValidSeasonNode(edge.node)) continue;
              if (collected.size >= MAX_NODES && !collected.has(edge.node.id)) continue;
              addNode(edge.node);
            }
          }
        } catch (err) {
          console.warn("[AniList getAnimeSeasons] Chain resolution failed, using collected seeds:", err);
          break;
        }
      }
    }

    return dedupeAndSortSeasons(Array.from(collected.values()));
  },
};
