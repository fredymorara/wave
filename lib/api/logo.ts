interface AniZipImage {
  coverType?: string;
  url?: string;
  language?: string;
  lang?: string;
}

interface AniZipResponse {
  images?: AniZipImage[];
  mappings?: {
    imdb_id?: string | null;
    themoviedb_id?: number | string | null;
  };
}

interface ArmResponse {
  imdb?: string | null;
  themoviedb?: number | null;
}

interface CinemetaCatalogItem {
  id?: string;
  imdb_id?: string;
  name?: string;
  logo?: string;
}

interface CinemetaMeta {
  logo?: string;
  background?: string;
}

interface TmdbImagesResponse {
  logos?: Array<{
    file_path?: string;
    vote_average?: number;
  }>;
  backdrops?: Array<{
    file_path?: string;
    vote_average?: number;
  }>;
}

export interface ResolveAnimeLogoOptions {
  anilistId?: number | null;
  malId?: number | null;
  title?: string | null;
  format?: string | null;
}

export interface ResolvedAnimeArtwork {
  logoUrl: string | null;
  backdropUrl: string | null;
}

function normalizeTitle(input: string): string {
  return input
    .toLowerCase()
    .replace(/['’`:!?.,\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function stripSeasonSuffix(title: string): string {
  return title
    .replace(/\s*(?::|\-|–)?\s*(?:the\s+)?(?:final\s+season|season\s+\d+|\d+(?:st|nd|rd|th)\s+season|part\s+\d+|cour\s+\d+)\b.*$/i, "")
    .trim();
}

async function verifyImageUrl(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "HEAD",
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(3000),
    });
    return (
      res.ok &&
      (res.headers.get("content-type") || "").startsWith("image/")
    );
  } catch {
    return false;
  }
}

async function fetchAniZip(
  anilistId?: number | null,
  malId?: number | null
): Promise<AniZipResponse | null> {
  const fetchByQuery = async (query: string): Promise<AniZipResponse | null> => {
    try {
      const res = await fetch(`https://api.ani.zip/mappings?${query}`, {
        next: { revalidate: 86400 },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return null;
      return (await res.json()) as AniZipResponse;
    } catch {
      return null;
    }
  };

  if (malId) {
    const malResult = await fetchByQuery(`mal_id=${malId}`);
    if (malResult?.mappings || (Array.isArray(malResult?.images) && malResult.images.length > 0)) {
      return malResult;
    }
    if (anilistId && anilistId !== malId) {
      return fetchByQuery(`anilist_id=${anilistId}`);
    }
    return malResult;
  }

  if (anilistId) {
    return fetchByQuery(`anilist_id=${anilistId}`);
  }

  return null;
}

async function fetchArmIds(
  anilistId?: number | null,
  malId?: number | null
): Promise<ArmResponse | null> {
  const fetchBySource = async (source: string, id: number): Promise<ArmResponse | null> => {
    try {
      const res = await fetch(
        `https://arm.haglund.dev/api/v2/ids?source=${source}&id=${id}`,
        {
          next: { revalidate: 86400 },
          signal: AbortSignal.timeout(3500),
        }
      );
      if (!res.ok) return null;
      return (await res.json()) as ArmResponse;
    } catch {
      return null;
    }
  };

  if (malId) {
    const malResult = await fetchBySource("myanimelist", malId);
    if (malResult?.imdb || malResult?.themoviedb) {
      return malResult;
    }
    if (anilistId && anilistId !== malId) {
      return fetchBySource("anilist", anilistId);
    }
    return malResult;
  }

  if (anilistId) {
    return fetchBySource("anilist", anilistId);
  }

  return null;
}

async function searchCinemetaImdbId(
  title: string,
  isMovie: boolean
): Promise<string | null> {
  const cleanTitle = stripSeasonSuffix(title) || title.trim();
  if (!cleanTitle) return null;

  const mediaType = isMovie ? "movie" : "series";
  const normalizedTarget = normalizeTitle(cleanTitle);

  try {
    const res = await fetch(
      `https://v3-cinemeta.strem.io/catalog/${mediaType}/top/search=${encodeURIComponent(cleanTitle)}.json`,
      {
        next: { revalidate: 86400 },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { metas?: CinemetaCatalogItem[] };
    const metas = Array.isArray(data.metas) ? data.metas : [];

    const exact = metas.find((m) => {
      const candidateId = m.imdb_id || m.id || "";
      if (!/^tt\d+$/.test(candidateId) || !m.name) return false;
      const norm = normalizeTitle(m.name);
      return norm === normalizedTarget || norm.startsWith(`${normalizedTarget} `);
    });

    if (exact) return exact.imdb_id || exact.id || null;
  } catch {
    // ignore search failure
  }
  return null;
}

async function fetchTmdbEnglishLogo(
  tmdbId: number | string,
  isMovie: boolean
): Promise<string | null> {
  const key = process.env.TMDB_API_KEY;
  if (!key) return null;
  const mediaType = isMovie ? "movie" : "tv";

  try {
    const res = await fetch(
      `https://api.themoviedb.org/3/${mediaType}/${tmdbId}/images?api_key=${encodeURIComponent(key)}&include_image_language=en`,
      {
        next: { revalidate: 86400 },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as TmdbImagesResponse;
    const logos = Array.isArray(data.logos) ? data.logos : [];
    if (logos.length === 0) return null;

    const sorted = [...logos].sort((a, b) => {
      const aPng = a.file_path?.endsWith(".png") ? 1 : 0;
      const bPng = b.file_path?.endsWith(".png") ? 1 : 0;
      if (aPng !== bPng) return bPng - aPng;
      return (b.vote_average ?? 0) - (a.vote_average ?? 0);
    });

    const bestPath = sorted[0]?.file_path;
    return bestPath ? `https://image.tmdb.org/t/p/w500${bestPath}` : null;
  } catch {
    return null;
  }
}

async function fetchTmdbBackdrop(
  tmdbId: number | string,
  isMovie: boolean
): Promise<string | null> {
  const key = process.env.TMDB_API_KEY;
  if (!key) return null;
  const mediaType = isMovie ? "movie" : "tv";

  try {
    const res = await fetch(
      `https://api.themoviedb.org/3/${mediaType}/${tmdbId}/images?api_key=${encodeURIComponent(key)}&include_image_language=null,en`,
      {
        next: { revalidate: 86400 },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as TmdbImagesResponse;
    const backdrops = Array.isArray(data.backdrops) ? data.backdrops : [];
    if (backdrops.length === 0) return null;

    const sorted = [...backdrops].sort(
      (a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0)
    );
    const bestPath = sorted[0]?.file_path;
    return bestPath ? `https://image.tmdb.org/t/p/w1280${bestPath}` : null;
  } catch {
    return null;
  }
}

async function fetchCinemetaMeta(
  imdbId: string,
  isMovie: boolean
): Promise<CinemetaMeta | null> {
  const mediaType = isMovie ? "movie" : "series";
  try {
    const res = await fetch(
      `https://v3-cinemeta.strem.io/meta/${mediaType}/${imdbId}.json`,
      {
        next: { revalidate: 86400 },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { meta?: CinemetaMeta };
    return data.meta ?? null;
  } catch {
    return null;
  }
}

export async function resolveAnimeArtwork({
  anilistId,
  malId,
  title,
  format,
}: ResolveAnimeLogoOptions): Promise<ResolvedAnimeArtwork> {
  const isMovie = format?.toUpperCase() === "MOVIE";

  const aniZipData = await fetchAniZip(anilistId, malId);
  let imdbId =
    typeof aniZipData?.mappings?.imdb_id === "string" &&
    /^tt\d+$/.test(aniZipData.mappings.imdb_id)
      ? aniZipData.mappings.imdb_id
      : null;
  let tmdbId: number | string | null =
    aniZipData?.mappings?.themoviedb_id ?? null;

  if (!imdbId || !tmdbId) {
    const armData = await fetchArmIds(anilistId, malId);
    if (!imdbId && typeof armData?.imdb === "string" && /^tt\d+$/.test(armData.imdb)) {
      imdbId = armData.imdb;
    }
    if (!tmdbId && armData?.themoviedb) {
      tmdbId = armData.themoviedb;
    }
  }

  if (!imdbId && title) {
    imdbId = await searchCinemetaImdbId(title, isMovie);
  }

  // Share a single Cinemeta meta request if either logo or backdrop falls back to it
  let cinemetaMetaPromise: Promise<CinemetaMeta | null> | null = null;
  const getCinemetaMeta = () => {
    if (!imdbId) return Promise.resolve(null);
    if (!cinemetaMetaPromise) {
      cinemetaMetaPromise = fetchCinemetaMeta(imdbId, isMovie);
    }
    return cinemetaMetaPromise;
  };

  const resolveLogo = async (): Promise<string | null> => {
    // 1. Optional TMDB English clearlogo
    if (tmdbId && process.env.TMDB_API_KEY) {
      const tmdbLogo = await fetchTmdbEnglishLogo(tmdbId, isMovie);
      if (tmdbLogo) return tmdbLogo;
    }

    // 2. MetaHub Large -> Medium (keyless Fanart.tv/TMDB English logos via IMDb ID)
    if (imdbId) {
      const largeUrl = `https://images.metahub.space/logo/large/${imdbId}/img`;
      if (await verifyImageUrl(largeUrl)) return largeUrl;

      const mediumUrl = `https://images.metahub.space/logo/medium/${imdbId}/img`;
      if (await verifyImageUrl(mediumUrl)) return mediumUrl;

      // 3. Cinemeta Meta logo fallback
      const meta = await getCinemetaMeta();
      if (typeof meta?.logo === "string" && meta.logo.startsWith("https://")) {
        return meta.logo;
      }
    }

    // 4. Explicitly English-tagged ani.zip clearlogo
    if (Array.isArray(aniZipData?.images)) {
      const englishLogo = aniZipData.images.find((img) => {
        const type = img?.coverType?.toLowerCase();
        const lang = (img?.language ?? img?.lang)?.toLowerCase();
        return (
          (type === "clearlogo" || type === "logo") &&
          typeof img.url === "string" &&
          img.url.startsWith("https://") &&
          Boolean(lang && lang.startsWith("en"))
        );
      });
      if (englishLogo?.url) return englishLogo.url;
    }

    return null;
  };

  const resolveBackdrop = async (): Promise<string | null> => {
    // 1. Optional TMDB 16:9 HD backdrop
    if (tmdbId && process.env.TMDB_API_KEY) {
      const tmdbBackdrop = await fetchTmdbBackdrop(tmdbId, isMovie);
      if (tmdbBackdrop) return tmdbBackdrop;
    }

    // 2. MetaHub Large -> Medium 16:9 HD backdrop
    if (imdbId) {
      const largeUrl = `https://images.metahub.space/background/large/${imdbId}/img`;
      if (await verifyImageUrl(largeUrl)) return largeUrl;

      const mediumUrl = `https://images.metahub.space/background/medium/${imdbId}/img`;
      if (await verifyImageUrl(mediumUrl)) return mediumUrl;
    }

    // 3. ani.zip fanart/background
    if (Array.isArray(aniZipData?.images)) {
      const fanart = aniZipData.images.find((img) => {
        const type = img?.coverType?.toLowerCase();
        return (
          (type === "fanart" || type === "background") &&
          typeof img.url === "string" &&
          img.url.startsWith("https://")
        );
      });
      if (fanart?.url) return fanart.url;
    }

    // 4. Cinemeta Meta background fallback
    if (imdbId) {
      const meta = await getCinemetaMeta();
      if (
        typeof meta?.background === "string" &&
        meta.background.startsWith("https://")
      ) {
        return meta.background;
      }
    }

    return null;
  };

  const [logoUrl, backdropUrl] = await Promise.all([
    resolveLogo(),
    resolveBackdrop(),
  ]);

  return { logoUrl, backdropUrl };
}

export async function resolveAnimeLogo(
  opts: ResolveAnimeLogoOptions
): Promise<string | null> {
  const { logoUrl } = await resolveAnimeArtwork(opts);
  return logoUrl;
}
