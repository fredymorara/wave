"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useEffect, useMemo, useRef } from "react";
import { Play, Star, MessageSquare, Mic } from "lucide-react";
import { useAnimeDetails } from "@/hooks/useAnime";
import { useAnimeArtwork } from "@/hooks/useAnimeArtwork";
import { type AniListAnime, isSafeAnime } from "@/lib/api/anilist";
import { sanitizeAnimeHtml } from "@/lib/utils/sanitizeHtml";
import { getTmdbSrcSet } from "@/lib/utils/imageVariants";
import { RouteLoading } from "@/components/ui/RouteLoading";
import { RouteLoadError } from "@/components/ui/RouteLoadError";
import { AnimeTitleLogo } from "@/components/ui/AnimeTitleLogo";
import { useAnimePageMetadata } from "@/hooks/useAnimePageMetadata";
import { WatchlistButton } from "@/components/watchlist/WatchlistButton";
import { useWatchStore, getAnimeResumeInfo } from "@/store/useWatchStore";
import { useMounted } from "@/hooks/useMounted";

function calculateBaseEpisodes(anime: AniListAnime, isSubCount?: number | null): number {
  if (anime.status === 'NOT_YET_RELEASED') return 0;
  if (anime.nextAiringEpisode) {
    return Math.max(0, anime.nextAiringEpisode.episode - 1);
  }
  if (anime.status === 'RELEASING') {
    if (isSubCount) return isSubCount;
    if (anime.episodes) return anime.episodes;
    if (anime.startDate?.year && anime.startDate?.month) {
      const start = new Date(anime.startDate.year, anime.startDate.month - 1, anime.startDate.day || 1);
      const elapsedWeeks = Math.floor((Date.now() - start.getTime()) / (7 * 24 * 60 * 60 * 1000));
      return Math.max(1, Math.min(elapsedWeeks + 1, 2000));
    }
    return 12;
  }
  return anime.episodes || isSubCount || 0;
}

function getApplicableEpisodes(
  baseEpisodes: number,
  anime: AniListAnime,
  counts: { is_sub: number | null, is_dub: number | null } | null,
  language: "sub" | "dub"
): number {
  if (!counts) return baseEpisodes;
  const limit = language === "dub" ? counts.is_dub : counts.is_sub;
  if (limit !== null && limit !== undefined && limit > 0) {
    if (anime.nextAiringEpisode) return Math.min(baseEpisodes, limit);
    if (anime.status === 'FINISHED' && anime.episodes) return Math.min(anime.episodes, limit);
    return limit;
  }
  return language === "dub" ? 0 : baseEpisodes;
}

function getCleanDescription(description?: string | null): string {
  if (!description) return 'No description available.';
  const sourceIndex = description.search(/(\(|<i>)?Source:/i);
  if (sourceIndex === -1) return description;
  return description.slice(0, sourceIndex).replace(/<br\s*\/?>\s*$/i, '');
}

function truncateDescription(description: string, maxCharacters = 500): string {
  let characters = 0;
  let truncated = false;
  const openTags: string[] = [];
  const output: string[] = [];

  for (const token of description.match(/<[^>]+>|[^<]+/g) ?? []) {
    if (token.startsWith("<")) {
      output.push(token);
      const closingTag = token.match(/^<\s*\/\s*([a-z0-9]+)/i);
      const openingTag = token.match(/^<\s*([a-z0-9]+)/i);

      if (closingTag) {
        const index = openTags.lastIndexOf(closingTag[1].toLowerCase());
        if (index !== -1) openTags.splice(index, 1);
      } else if (openingTag && !/\/\s*>$/.test(token) && !/^(br|hr|img|meta|input)$/i.test(openingTag[1])) {
        openTags.push(openingTag[1].toLowerCase());
      }
      continue;
    }

    const remaining = maxCharacters - characters;
    if (token.length <= remaining) {
      output.push(token);
      characters += token.length;
      continue;
    }

    output.push(`${token.slice(0, Math.max(0, remaining)).trimEnd()}…`);
    truncated = true;
    break;
  }

  if (!truncated) return description;
  return `${output.join("")}${openTags.reverse().map((tag) => `</${tag}>`).join("")}`;
}

interface AnimeClientProps {
  readonly id: string;
}

export default function AnimeClient({ id }: AnimeClientProps) {
  const { data: anime, isLoading: isAnimeLoading, isError, refetch } = useAnimeDetails(id);
  const artwork = useAnimeArtwork({
    anilistId: anime?.id,
    malId: anime?.idMal,
    title: anime?.title.english || anime?.title.romaji,
    format: anime?.format,
    enabled: Boolean(anime),
  });
  useAnimePageMetadata(anime);
  const [episodeChunk, setEpisodeChunk] = useState(0);
  const [language, setLanguage] = useState<"sub" | "dub">("sub");
  const [counts, setCounts] = useState<{ is_sub: number | null, is_dub: number | null } | null>(null);
  const [expandedFranchiseId, setExpandedFranchiseId] = useState<string | null>(null);
  const mounted = useMounted();
  const parallaxLayerRef = useRef<HTMLDivElement>(null);
  const hasAnime = Boolean(anime);

  // Delta-time normalized 60/120fps+ GPU scroll parallax (direct leaf mutation, zero React re-renders)
  useEffect(() => {
    if (typeof window === "undefined" || !hasAnime) return;
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mediaQuery.matches) return;

    const MAX_SCROLL = 900;
    const getRatio = () => (window.innerWidth < 768 ? 0.18 : 0.28);

    const applyTransform = (y: number) => {
      const el = parallaxLayerRef.current;
      if (!el) return;
      const parallaxY = y * getRatio();
      const opacity = Math.max(0.88 - y / 1800, 0.45);
      el.style.transform = `translate3d(0, ${parallaxY.toFixed(1)}px, 0) scale(1.06)`;
      el.style.opacity = opacity.toFixed(3);
    };

    let targetY = Math.min(window.scrollY, MAX_SCROLL);
    let currentY = targetY;
    let animationFrameId = 0;
    let lastTime = 0;
    let isRunning = false;

    applyTransform(currentY);

    const render = (now: number) => {
      const dt = lastTime ? Math.min((now - lastTime) / 16.667, 3) : 1;
      lastTime = now;
      const factor = 1 - Math.pow(1 - 0.16, dt);
      currentY += (targetY - currentY) * factor;

      if (Math.abs(targetY - currentY) < 0.25) {
        currentY = targetY;
        applyTransform(currentY);
        isRunning = false;
        lastTime = 0;
        return;
      }

      applyTransform(currentY);
      animationFrameId = requestAnimationFrame(render);
    };

    const handleScroll = () => {
      const nextTarget = Math.min(Math.max(window.scrollY, 0), MAX_SCROLL);
      if (nextTarget === targetY) return;
      targetY = nextTarget;
      if (!isRunning) {
        isRunning = true;
        lastTime = 0;
        animationFrameId = requestAnimationFrame(render);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      cancelAnimationFrame(animationFrameId);
    };
  }, [hasAnime]);

  const watchHistoryItem = useWatchStore((state) => state.history[String(id)]);

  // Fetch Anikoto Sub/Dub counts with cleanup signal
  useEffect(() => {
    const controller = new AbortController();
    async function fetchCounts() {
      try {
        const queryParams = new URLSearchParams();
        if (anime?.idMal) queryParams.set("malId", String(anime.idMal));
        if (anime?.id) queryParams.set("aniId", String(anime.id));
        const url = `/api/episodes/${id}${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
        const res = await fetch(url, { signal: controller.signal });
        if (res.ok) {
          const data = (await res.json()) as { is_sub?: number | null; is_dub?: number | null };
          if (data && (typeof data.is_sub === 'number' || typeof data.is_dub === 'number' || data.is_sub !== undefined)) {
            setCounts({ is_sub: data.is_sub ?? null, is_dub: data.is_dub ?? null });
          }
        }
      } catch (err: unknown) {
        if ((err as Error)?.name !== 'AbortError') {
          console.error("Failed to fetch episode counts", err);
        }
      }
    }
    if (anime) fetchCounts();
    return () => controller.abort();
  }, [anime, id]);

  const baseEpisodes = useMemo(
    () => (anime ? calculateBaseEpisodes(anime, counts?.is_sub) : 0),
    [anime, counts?.is_sub]
  );
  const numEpisodes = useMemo(
    () => (anime ? getApplicableEpisodes(baseEpisodes, anime, counts, language) : 0),
    [baseEpisodes, anime, counts, language]
  );
  const episodeArray = useMemo(
    () => Array.from({ length: numEpisodes }, (_, i) => i + 1),
    [numEpisodes]
  );

  const resumeInfo = mounted ? getAnimeResumeInfo(watchHistoryItem, numEpisodes) : null;
  const targetEpisode = resumeInfo?.hasProgress ? resumeInfo.episode : 1;
  const effectiveResumeLang = (resumeInfo?.hasProgress ? resumeInfo.language : language) || "sub";
  const finalResumeLang = (effectiveResumeLang === "dub" && counts && counts.is_dub !== null && targetEpisode > counts.is_dub) ? "sub" : effectiveResumeLang;

  const CHUNK_SIZE = 100;
  const numChunks = Math.ceil(episodeArray.length / CHUNK_SIZE);
  const currentEpisodes = useMemo(
    () => episodeArray.slice(episodeChunk * CHUNK_SIZE, (episodeChunk + 1) * CHUNK_SIZE),
    [episodeArray, episodeChunk]
  );
  const cleanDescription = useMemo(
    () => (anime ? getCleanDescription(anime.description) : ''),
    [anime]
  );
  const synopsis = useMemo(
    () => truncateDescription(cleanDescription),
    [cleanDescription]
  );
  const dubAvailabilityUnknown = counts !== null && counts.is_dub === null;
  const dubUnavailable = counts !== null && typeof counts.is_dub === "number" && counts.is_dub <= 0;

  const allRelations = useMemo(() => anime?.relations ?? [], [anime?.relations]);
  const mainRelations = useMemo(
    () => allRelations.filter((rel) => rel.relationType === "PREQUEL" || rel.relationType === "SEQUEL"),
    [allRelations]
  );
  const hasExtraRelations = allRelations.length > mainRelations.length;
  const showAllFranchise = expandedFranchiseId === id;
  const visibleRelations = showAllFranchise ? allRelations : mainRelations;

  if (isAnimeLoading && !anime) {
    return <RouteLoading message="Loading anime details..." />;
  }

  if (!anime && isError) {
    return <RouteLoadError message="Unable to load anime details." onRetry={() => { void refetch(); }} />;
  }

  if (!anime || !isSafeAnime(anime)) {
    return (
      <div className="flex-1 flex min-h-screen flex-col items-center justify-center gap-4 bg-void-black px-4 text-center text-on-surface">
        <h1 className="font-headline-xl text-headline-xl">Anime not found</h1>
        <p className="max-w-md text-on-surface-variant">This title may have been removed or its page could not be found.</p>
        <Link href="/search" className="min-h-11 px-5 py-3 font-label-caps text-xs text-neon-crimson border border-neon-crimson/50 hover:bg-neon-crimson/10 transition-colors">
          RETURN TO LIBRARY
        </Link>
      </div>
    );
  }

  const backdropSrc =
    artwork.backdropUrl ||
    anime.bannerImage ||
    anime.coverImage.extraLarge ||
    anime.coverImage.large ||
    "";
  const backdropSrcSet = getTmdbSrcSet(backdropSrc, "backdrop");

  return (
    <div className="relative min-h-screen overflow-x-clip bg-void-black">
      <div className="relative z-10 w-full min-h-120 md:min-h-140 lg:min-h-160 flex items-end">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 -bottom-36 sm:-bottom-44 md:-bottom-56 z-0 overflow-hidden contain-[layout_style_paint]"
        >
          <div
            ref={parallaxLayerRef}
            className="absolute inset-0 will-change-transform"
            style={{
              transform: "translate3d(0, 0px, 0) scale(1.06)",
              opacity: 0.88,
            }}
          >
            {backdropSrc &&
              (backdropSrcSet ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={backdropSrc}
                  srcSet={backdropSrcSet}
                  sizes="100vw"
                  alt=""
                  decoding="async"
                  fetchPriority="high"
                  className="absolute inset-0 h-full w-full object-cover object-center"
                />
              ) : (
                <Image
                  src={backdropSrc}
                  alt=""
                  fill
                  unoptimized
                  sizes="100vw"
                  decoding="async"
                  className="object-cover object-center"
                  priority
                />
              ))}
          </div>
          <div className="absolute inset-0 bg-linear-to-r from-void-black/88 via-void-black/38 to-transparent" />
          <div className="md:hidden absolute inset-0 bg-linear-to-t from-void-black/80 via-void-black/25 to-transparent" />
          <div className="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-void-black/65 via-void-black/20 to-transparent" />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(to bottom, rgba(2,2,4,0) 0%, rgba(2,2,4,0) 34%, rgba(2,2,4,0.26) 52%, rgba(2,2,4,0.62) 68%, rgba(2,2,4,0.88) 84%, #020204 100%)",
            }}
          />
        </div>

        <div className="relative z-20 w-full px-margin-mobile md:px-margin-desktop pt-24 md:pt-32 lg:pt-36 pb-10 md:pb-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-end">
            <div className="lg:col-span-7 flex flex-col gap-4 md:flex-row md:items-center md:gap-6 min-w-0">
              <div className="flex items-end gap-4 md:block min-w-0">
                <div className="relative w-24 h-36 md:w-44 md:h-64 lg:w-48 lg:h-72 shrink-0 border-2 border-outline-variant/30 shadow-[0_0_30px_rgba(255,0,60,0.2)] clip-corner bg-surface-container overflow-hidden">
                  <Image
                    src={anime.coverImage.extraLarge || anime.coverImage.large}
                    alt={anime.title.english || anime.title.romaji || ""}
                    fill
                    unoptimized
                    sizes="(max-width: 768px) 96px, 192px"
                    className="object-cover"
                    priority
                  />
                </div>
                <div className="flex-1 min-w-0 md:hidden flex flex-col gap-2 pb-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-label-caps text-cyber-cyan uppercase tracking-widest border border-cyber-cyan px-2 py-0.5 text-[11px] clip-corner bg-cyber-cyan/10">
                      {anime.format || "TV"}
                    </span>
                    {anime.seasonYear && (
                      <span className="font-label-caps text-on-surface-variant text-[11px]">
                        {anime.seasonYear}
                      </span>
                    )}
                    <span className="font-label-caps text-on-surface-variant text-[11px] uppercase">
                      &bull; {anime.status?.replace('_', ' ')}
                    </span>
                  </div>
                  <AnimeTitleLogo
                    anilistId={anime.id}
                    malId={anime.idMal}
                    title={anime.title.english || anime.title.romaji || "Anime"}
                    format={anime.format}
                    size="details"
                    fallbackClassName="block font-headline-xl text-2xl text-white leading-tight drop-shadow-[0_0_10px_rgba(255,255,255,0.2)] line-clamp-3"
                  />
                </div>
              </div>

              <div className="flex-1 min-w-0 flex flex-col gap-3">
              <div className="hidden md:flex flex-wrap items-center gap-2 mb-1">
                <span className="font-label-caps text-cyber-cyan uppercase tracking-widest border border-cyber-cyan px-2 py-0.5 text-xs clip-corner bg-cyber-cyan/10">
                  {anime.format || "TV"}
                </span>
                {anime.seasonYear && (
                  <span className="font-label-caps text-on-surface-variant text-xs">
                    {anime.seasonYear}
                  </span>
                )}
                <span className="font-label-caps text-on-surface-variant text-xs uppercase">
                  &bull; {anime.status?.replace('_', ' ')}
                </span>
              </div>

              <div className="hidden md:block">
                <AnimeTitleLogo
                  anilistId={anime.id}
                  malId={anime.idMal}
                  title={anime.title.english || anime.title.romaji || "Anime"}
                  format={anime.format}
                  size="details"
                  fallbackClassName="block font-headline-xl text-3xl md:text-5xl lg:text-display text-white leading-tight drop-shadow-[0_0_10px_rgba(255,255,255,0.2)]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 mt-2">
                <div className="flex items-center gap-1.5 text-neon-crimson font-bold font-headline-lg">
                  <Star className="w-5 h-5 fill-neon-crimson text-neon-crimson drop-shadow-[0_0_5px_#FF003C]" />
                  <span>{anime.averageScore ? `${(anime.averageScore / 10).toFixed(1)}/10` : "N/A"}</span>
                </div>

                {counts && (
                  <div className="flex items-center gap-3 bg-surface-container px-3 py-1 clip-chip border border-outline-variant/30 font-label-caps text-xs">
                    <div className="flex items-center gap-1">
                      <span className="text-on-surface-variant">SUB:</span>
                      <span className="text-white font-bold">{counts.is_sub ?? '?'}</span>
                    </div>
                    <div className="w-px h-3 bg-outline-variant/50"></div>
                    <div className="flex items-center gap-1">
                      <span className="text-on-surface-variant">DUB:</span>
                      <span className="text-white font-bold">{counts.is_dub ?? '?'}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2 mt-4">
                {anime.genres.map((g: string) => (
                  <span key={g} className="font-label-caps text-xs uppercase tracking-wider px-3 py-1 border border-outline-variant/30 text-on-surface-variant clip-chip">
                    {g}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 sm:gap-4 mt-4 sm:mt-6">
                <Link
                  href={`/watch/${id}/${targetEpisode}?lang=${finalResumeLang}`}
                  className="inline-flex items-center justify-center gap-2 bg-neon-crimson text-void-black font-label-caps text-xs sm:text-sm font-bold px-5 sm:px-8 py-3 sm:py-4 clip-corner hover:bg-white transition-[transform,background-color,color] duration-200 sm:scale-105 active:scale-95 group"
                >
                  <Play className="w-5 h-5 fill-void-black group-hover:scale-110 transition-transform duration-200" />
                  {resumeInfo?.hasProgress
                    ? (resumeInfo.isCompleted
                        ? (anime.status === "FINISHED"
                            ? `COMPLETED • REPLAY EP ${resumeInfo.episode}`
                            : `CAUGHT UP (EP ${resumeInfo.episode}) • REPLAY`)
                        : resumeInfo.isNextEpisode
                        ? `CONTINUE EP ${resumeInfo.episode}`
                        : `RESUME EP ${resumeInfo.episode}${resumeInfo.percentage > 0 ? ` (${resumeInfo.percentage}%)` : ""}`)
                    : "START WATCHING"}
                </Link>
                {resumeInfo?.hasProgress && (resumeInfo.episode > 1 || resumeInfo.isCompleted) && (
                  <Link
                    href={`/watch/${id}/1?lang=${language === "dub" && counts && counts.is_dub !== null && 1 > counts.is_dub ? "sub" : language}`}
                    className="font-label-caps text-xs text-on-surface-variant hover:text-white border border-outline-variant/50 hover:border-cyber-cyan px-4 py-4 clip-chip transition-[transform,border-color,color] duration-200 active:scale-95"
                  >
                    WATCH EP 1
                  </Link>
                )}
                <WatchlistButton animeId={id as string} />
              </div>
              </div>
            </div>

            <aside className="lg:col-span-5 min-w-0">
              <div className="synopsis-copy bg-transparent border-0 p-0 md:bg-void-black/65 md:border md:border-outline-variant/25 md:border-l-2 md:border-l-neon-crimson/70 md:p-6 md:clip-corner">
                <h2 className="mb-3 font-label-caps text-xs uppercase tracking-widest text-cyber-cyan">
                  SYNOPSIS
                </h2>
                <div
                  className="text-left font-body-md text-sm md:text-base leading-relaxed text-on-surface-variant"
                  dangerouslySetInnerHTML={{ __html: sanitizeAnimeHtml(synopsis) }}
                />
              </div>
            </aside>
          </div>
        </div>
      </div>

      <div className="relative z-20 w-full">

        {allRelations.length > 0 && (
          <section className="px-margin-mobile md:px-margin-desktop py-8 border-b border-outline-variant/20">
            <div className={`flex flex-wrap items-center justify-between gap-4 border-b border-outline-variant pb-4 ${visibleRelations.length > 0 ? "mb-6" : ""}`}>
              <h2 className="font-headline-xl text-xl text-on-surface tracking-wider">
                FRANCHISE{" "}
                <span className="text-neon-crimson font-label-caps text-xs align-top">
                  {visibleRelations.length > 0 ? visibleRelations.length : allRelations.length}
                </span>
              </h2>

              {hasExtraRelations && (
                mainRelations.length > 0 ? (
                  <div className="flex items-center gap-1.5 bg-surface-container px-1.5 py-1 clip-chip border border-outline-variant/30">
                    <button
                      type="button"
                      aria-pressed={!showAllFranchise}
                      onClick={() => setExpandedFranchiseId(null)}
                      className={`font-label-caps text-xs px-3 py-1.5 transition-[transform,background-color,color] duration-200 active:scale-95 cursor-pointer clip-chip ${
                        !showAllFranchise
                          ? "bg-neon-crimson text-void-black font-bold shadow-[0_0_10px_rgba(255,0,60,0.5)]"
                          : "bg-surface-container-low text-on-surface-variant hover:bg-surface-glass hover:text-white"
                      }`}
                    >
                      MAIN ({mainRelations.length})
                    </button>
                    <button
                      type="button"
                      aria-pressed={showAllFranchise}
                      onClick={() => setExpandedFranchiseId(id)}
                      className={`font-label-caps text-xs px-3 py-1.5 transition-[transform,background-color,color] duration-200 active:scale-95 cursor-pointer clip-chip ${
                        showAllFranchise
                          ? "bg-neon-crimson text-void-black font-bold shadow-[0_0_10px_rgba(255,0,60,0.5)]"
                          : "bg-surface-container-low text-on-surface-variant hover:bg-surface-glass hover:text-white"
                      }`}
                    >
                      ALL ({allRelations.length})
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-pressed={showAllFranchise}
                    onClick={() => setExpandedFranchiseId(showAllFranchise ? null : id)}
                    className={`font-label-caps text-xs px-3 py-1.5 transition-[transform,background-color,color] duration-200 active:scale-95 cursor-pointer clip-chip ${
                      showAllFranchise
                        ? "bg-neon-crimson text-void-black font-bold shadow-[0_0_10px_rgba(255,0,60,0.5)]"
                        : "bg-surface-container-low text-on-surface-variant hover:bg-surface-glass hover:text-white border border-outline-variant/30"
                    }`}
                  >
                    {showAllFranchise ? `HIDE (${allRelations.length})` : `SHOW ALL (${allRelations.length})`}
                  </button>
                )
              )}
            </div>

            {visibleRelations.length > 0 && (
              <div className="flex overflow-x-auto snap-x snap-mandatory hide-scrollbar gap-3 md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 md:gap-4 pb-2 md:pb-4">
                {visibleRelations.map((rel, idx) => (
                  <Link
                    key={`${rel.idMal || rel.id}-${rel.relationType}-${idx}`}
                    href={`/anime/${rel.idMal}`}
                    className="shrink-0 w-[76vw] sm:w-[46vw] md:w-auto snap-start flex gap-4 group hover:bg-surface-glass p-3 transition-[transform,border-color,background-color] duration-200 active:scale-[0.98] border border-outline-variant/30 hover:border-neon-crimson clip-corner bg-surface-container/30"
                  >
                    <div className="relative w-16 h-24 shrink-0 bg-surface-container overflow-hidden clip-corner">
                      {(rel.coverImage?.large || rel.coverImage?.extraLarge) && (
                        <Image
                          src={rel.coverImage.large || rel.coverImage.extraLarge}
                          alt={rel.title?.english || rel.title?.romaji || ""}
                          fill
                          unoptimized
                          sizes="64px"
                          decoding="async"
                          className="object-cover opacity-80 group-hover:opacity-100 group-hover:scale-105 transition-[transform,opacity] duration-300 ease-out"
                        />
                      )}
                    </div>
                    <div className="flex flex-col justify-center overflow-hidden">
                      <span className="text-cyber-cyan font-label-caps text-xs uppercase mb-1 tracking-widest">{rel.relationType.replace('_', ' ')}</span>
                      <h3 className="font-headline-md text-sm text-on-surface line-clamp-2 group-hover:text-neon-crimson transition-colors">
                        {rel.title?.english || rel.title?.romaji}
                      </h3>
                      <span className="text-on-surface-variant font-label-caps text-xs mt-2">
                        {rel.format || 'TV'} &bull; {rel.seasonYear || rel.startDate?.year || 'N/A'}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      <section className="relative z-20 px-margin-mobile md:px-margin-desktop py-margin-desktop grid grid-cols-1 lg:grid-cols-12 gap-gutter min-h-screen">
        {/* Left Column: Episodes */}
        <div className="lg:col-span-8 flex flex-col gap-stack-lg">
          <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-outline-variant pb-4 gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <h2 className="font-headline-xl text-headline-xl text-on-surface">EPISODES <span className="text-neon-crimson font-label-caps text-label-caps text-sm align-top">{numEpisodes}</span></h2>
              {anime.nextAiringEpisode && (
                <div className="text-xs font-label-caps text-neon-crimson border border-neon-crimson/30 bg-neon-crimson/5 px-3 py-1.5 clip-chip self-start flex items-center gap-2">
                  <span className="w-1.5 h-1.5 bg-neon-crimson animate-pulse shadow-[0_0_8px_rgba(255,0,60,0.8)]"></span>
                  EP {anime.nextAiringEpisode.episode} AIRS ON {new Date(anime.nextAiringEpisode.airingAt * 1000).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).toUpperCase()}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 bg-surface-container px-2 py-1 clip-chip border border-outline-variant/30">
              <button
                type="button"
                onClick={() => setLanguage("sub")}
                className={`flex items-center gap-1.5 font-label-caps text-xs px-3 py-1.5 transition-[transform,background-color,color] duration-200 active:scale-95 cursor-pointer clip-chip ${
                  language === "sub"
                    ? 'bg-neon-crimson text-void-black font-bold shadow-[0_0_10px_rgba(255,0,60,0.5)]'
                    : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-glass hover:text-white'
                }`}
              >
                <MessageSquare className="w-3 h-3" /> SUB
              </button>
              <button
                type="button"
                onClick={() => {
                  if (counts?.is_dub && counts.is_dub > 0) {
                    setLanguage("dub");
                  }
                }}
                disabled={dubAvailabilityUnknown || dubUnavailable}
                className={`flex items-center gap-1.5 font-label-caps text-xs px-3 py-1.5 transition-[transform,background-color,color] duration-200 active:scale-95 clip-chip ${
                  language === "dub"
                    ? 'bg-neon-crimson text-void-black font-bold shadow-[0_0_10px_rgba(255,0,60,0.5)]'
                    : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-glass hover:text-white'
                } ${dubAvailabilityUnknown || dubUnavailable ? 'opacity-30 cursor-not-allowed pointer-events-none' : 'cursor-pointer'}`}
                title={
                  dubAvailabilityUnknown
                    ? "Dub availability could not be confirmed"
                    : dubUnavailable
                      ? "Dub not available for this anime"
                      : "Switch to DUB"
                }
              >
                <Mic className="w-3 h-3" /> DUB
              </button>
            </div>
          </div>
          {(dubAvailabilityUnknown || dubUnavailable) && (
            <p role="status" className="mt-2 text-right font-label-caps text-xs text-on-surface-variant">
              {dubAvailabilityUnknown
                ? "DUB availability could not be confirmed for this title."
                : "DUB audio is not listed for this title."}
            </p>
          )}

          {/* Episode Pagination */}
          {numChunks > 1 && (
            <div className="flex flex-wrap gap-2 mb-4">
              {Array.from({ length: numChunks }).map((_, i) => {
                const start = i * CHUNK_SIZE + 1;
                const end = Math.min((i + 1) * CHUNK_SIZE, numEpisodes);
                return (
                  <button
                    type="button"
                    key={`chunk-${start}-${end}`}
                    onClick={() => setEpisodeChunk(i)}
                    className={`font-label-caps text-xs px-4 py-2 border clip-chip transition-[transform,background-color,border-color,color] duration-200 active:scale-95 ${
                      episodeChunk === i
                        ? 'bg-neon-crimson border-neon-crimson text-void-black font-bold'
                        : 'bg-surface-container border-outline-variant text-on-surface-variant hover:border-cyber-cyan hover:text-cyber-cyan'
                    }`}
                  >
                    EP {start} - {end}
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-10 gap-2">
            {currentEpisodes.length > 0 ? (
              currentEpisodes.map((epNum) => {
                const targetLang = (language === "dub" && counts && counts.is_dub !== null && epNum > counts.is_dub) ? "sub" : language;
                const isCurrentWatchEp = resumeInfo?.hasProgress && resumeInfo.episode === epNum;

                return (
                  <Link key={epNum} href={`/watch/${id}/${epNum}?lang=${targetLang}`}>
                    <div className={`relative min-h-11 bg-surface-container hover:bg-neon-crimson hover:text-void-black text-on-surface border transition-[transform,background-color,border-color,color] duration-150 active:scale-95 clip-chip text-center cursor-pointer flex items-center justify-center p-3 font-headline-lg ${
                      isCurrentWatchEp
                        ? 'border-cyber-cyan text-cyber-cyan shadow-[0_0_10px_rgba(0,240,255,0.3)] bg-cyber-cyan/10 font-bold'
                        : 'border-outline-variant hover:border-neon-crimson'
                    }`}>
                      {epNum}
                    </div>
                  </Link>
                );
              })
            ) : (
              <div className="col-span-full text-on-surface-variant py-8 font-label-caps text-center">No episodes currently available for {language.toUpperCase()}.</div>
            )}
          </div>
        </div>

        {/* Right Column: Recommendations & Franchise */}
        <div className="lg:col-span-4 flex flex-col gap-stack-lg mt-12 lg:mt-0">

          <div className="flex items-center justify-between border-b border-outline-variant pb-4">
            <h2 className="font-headline-xl text-xl text-on-surface tracking-wider">MORE LIKE THIS</h2>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {anime.recommendations?.slice(0, 6).map((rec) => (
              <Link
                key={rec.idMal || ""}
                href={`/anime/${rec.idMal || ""}`}
                className="relative aspect-3/4 bg-surface-container overflow-hidden group border border-outline-variant/30 hover:border-cyber-cyan transition-[transform,border-color] duration-200 hover:-translate-y-0.5 active:scale-[0.98] block clip-corner"
              >
                {(rec.coverImage?.large || rec.coverImage?.extraLarge) && (
                  <Image
                    src={rec.coverImage.large || rec.coverImage.extraLarge}
                    alt={rec.title?.english || rec.title?.romaji || ""}
                    fill
                    unoptimized
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                    decoding="async"
                    className="object-cover opacity-85 group-hover:opacity-100 group-hover:scale-105 transition-[transform,opacity] duration-300 ease-out z-0"
                  />
                )}
                <div className="absolute inset-0 bg-linear-to-t from-void-black via-void-black/20 to-transparent z-0" />
                <div className="absolute top-2 right-2 bg-void-black/90 text-neon-crimson font-label-caps text-xs px-2 py-1 border border-neon-crimson/50 clip-chip z-10">
                  {rec.averageScore ? (rec.averageScore / 10).toFixed(1) : "N/A"}
                </div>
                <div className="absolute bottom-0 left-0 w-full p-3 z-10">
                  <h3 className="font-headline-md text-sm text-white leading-tight line-clamp-2 group-hover:text-cyber-cyan transition-colors">
                    {rec.title?.english || rec.title?.romaji}
                  </h3>
                  <span className="font-label-caps text-xs text-on-surface-variant mt-1 inline-block">
                    {rec.format || 'TV'}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
