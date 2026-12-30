"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { AnimeSeasonItem } from "@/lib/api/anilist";
import { useWatchStore, getAnimeResumeInfo } from "@/store/useWatchStore";
import { useMounted } from "@/hooks/useMounted";

interface SeasonSelectorProps {
  readonly seasons: AnimeSeasonItem[];
  readonly currentAnimeId: number;
  readonly currentMalId: number | null;
  readonly currentRouteId: string;
  readonly effectiveLanguage: "sub" | "dub";
}

function getSeasonTargetId(season: AnimeSeasonItem): string {
  return String(season.idMal ?? season.id);
}

function isSeasonActive(
  season: AnimeSeasonItem,
  currentAnimeId: number,
  currentMalId: number | null,
  currentRouteId: string
): boolean {
  const targetId = getSeasonTargetId(season);
  if (targetId === currentRouteId) return true;
  if (currentMalId !== null && season.idMal !== null && season.idMal === currentMalId) return true;
  if (season.id === currentAnimeId) return true;
  return false;
}

function getSeasonDisplayTitle(season: AnimeSeasonItem): string {
  return season.title.english || season.title.romaji || "Untitled";
}

function getCommonWordPrefix(titles: string[]): string {
  if (titles.length < 2) return "";
  const splitTitles = titles.map((t) => t.trim().split(/\s+/));
  const first = splitTitles[0];
  let matchLen = 0;

  for (let i = 0; i < first.length; i++) {
    const word = first[i].toLowerCase().replace(/[:\-–,]+$/, "");
    const allMatch = splitTitles.every((words) => {
      if (i >= words.length) return false;
      return words[i].toLowerCase().replace(/[:\-–,]+$/, "") === word;
    });
    if (!allMatch) break;
    matchLen = i + 1;
  }

  const prefix = first.slice(0, matchLen).join(" ").replace(/[:\-–,\s]+$/, "");
  return prefix.length >= 4 ? prefix : "";
}

function getCompactSeasonLabel(
  season: AnimeSeasonItem,
  index: number,
  commonPrefix: string
): string {
  const rawTitle = getSeasonDisplayTitle(season).trim();
  const format = (season.format || "TV").toUpperCase();

  let stripped = rawTitle;
  if (commonPrefix && rawTitle.toLowerCase().startsWith(commonPrefix.toLowerCase())) {
    stripped = rawTitle
      .slice(commonPrefix.length)
      .replace(/^[\s:\-–—]+/, "")
      .trim();
  }

  if (!stripped) {
    if (format === "MOVIE") return "Movie";
    if (format === "OVA") return "OVA";
    if (format === "SPECIAL") return "Special";
    return `Season ${index + 1}`;
  }

  return stripped;
}

function getMobileIndexBadge(season: AnimeSeasonItem, index: number): string {
  const format = (season.format || "TV").toUpperCase();
  if (format === "MOVIE") return "MOV";
  if (format === "OVA") return "OVA";
  if (format === "SPECIAL") return "SP";
  return `S${index + 1}`;
}

export function SeasonSelector({
  seasons,
  currentAnimeId,
  currentMalId,
  currentRouteId,
  effectiveLanguage,
}: SeasonSelectorProps) {
  const history = useWatchStore((state) => state.history);
  const mounted = useMounted();

  const desktopRailRef = useRef<HTMLDivElement | null>(null);
  const mobileRailRef = useRef<HTMLDivElement | null>(null);
  const activeDesktopRef = useRef<HTMLDivElement | null>(null);
  const activeMobileRef = useRef<HTMLDivElement | null>(null);

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const commonPrefix = useMemo(
    () => getCommonWordPrefix(seasons.map(getSeasonDisplayTitle)),
    [seasons]
  );

  const updateScrollState = useCallback(() => {
    const el = desktopRailRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = desktopRailRef.current;
    if (!el) return;

    const rafId = requestAnimationFrame(updateScrollState);
    el.addEventListener("scroll", updateScrollState, { passive: true });
    const observer = new ResizeObserver(updateScrollState);
    observer.observe(el);

    return () => {
      cancelAnimationFrame(rafId);
      el.removeEventListener("scroll", updateScrollState);
      observer.disconnect();
    };
  }, [seasons.length, updateScrollState]);

  useEffect(() => {
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const behavior: ScrollBehavior = reducedMotion ? "auto" : "smooth";

    activeDesktopRef.current?.scrollIntoView({
      behavior,
      block: "nearest",
      inline: "center",
    });
    activeMobileRef.current?.scrollIntoView({
      behavior,
      block: "nearest",
      inline: "center",
    });
  }, [currentRouteId, seasons.length]);

  const scrollDesktop = (direction: "left" | "right") => {
    const el = desktopRailRef.current;
    if (!el) return;
    const delta = direction === "left" ? -Math.max(260, el.clientWidth * 0.7) : Math.max(260, el.clientWidth * 0.7);
    el.scrollBy({ left: delta, behavior: "smooth" });
  };

  if (seasons.length <= 1) return null;

  const hasDesktopOverflow = canScrollLeft || canScrollRight;

  return (
    <section aria-label="Seasons">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-outline-variant pb-3 mb-3 sm:mb-4 gap-3">
        <h2 className="font-headline-xl text-lg sm:text-xl text-on-surface uppercase tracking-widest">
          SEASONS{" "}
          <span className="text-neon-crimson font-label-caps text-xs align-top">
            {seasons.length}
          </span>
        </h2>

        {hasDesktopOverflow && (
          <div className="hidden sm:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollDesktop("left")}
              disabled={!canScrollLeft}
              aria-label="Scroll seasons left"
              className="h-8 w-8 flex items-center justify-center bg-surface-container border border-outline-variant/60 text-on-surface-variant hover:border-cyber-cyan hover:text-cyber-cyan disabled:opacity-30 disabled:pointer-events-none transition-[transform,border-color,color] duration-200 active:scale-95 clip-corner cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollDesktop("right")}
              disabled={!canScrollRight}
              aria-label="Scroll seasons right"
              className="h-8 w-8 flex items-center justify-center bg-surface-container border border-outline-variant/60 text-on-surface-variant hover:border-cyber-cyan hover:text-cyber-cyan disabled:opacity-30 disabled:pointer-events-none transition-[transform,border-color,color] duration-200 active:scale-95 clip-corner cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Mobile: compact single-row chip swimlane (no cards, no scrollbar) */}
      <div className="sm:hidden">
        <div
          ref={mobileRailRef}
          className="flex items-center gap-2 overflow-x-auto hide-scrollbar snap-x snap-mandatory scroll-smooth pb-0.5"
        >
          {seasons.map((season, index) => {
            const targetId = getSeasonTargetId(season);
            const isActive = isSeasonActive(
              season,
              currentAnimeId,
              currentMalId,
              currentRouteId
            );
            const isUpcoming = season.status === "NOT_YET_RELEASED";
            const compactLabel = getCompactSeasonLabel(season, index, commonPrefix);
            const isRedundantBadge = /^(?:season\s+|\d+(?:st|nd|rd|th)\s+season)/i.test(compactLabel);
            const badge = isRedundantBadge ? null : getMobileIndexBadge(season, index);
            const resumeInfo = mounted
              ? getAnimeResumeInfo(history[targetId], season.episodes ?? undefined)
              : null;
            const targetEpisode = resumeInfo?.hasProgress ? resumeInfo.episode : 1;

            const chipInner = (
              <>
                {badge && (
                  <span
                    className={`shrink-0 font-label-caps text-[10px] tracking-wider ${
                      isActive ? "text-void-black/80 font-bold" : "text-cyber-cyan"
                    }`}
                  >
                    {badge}
                  </span>
                )}
                <span className="truncate font-label-caps text-xs uppercase tracking-wide">
                  {compactLabel}
                </span>
                {isUpcoming ? (
                  <span className="shrink-0 font-label-caps text-[10px] text-on-surface-variant/70">
                    (SOON)
                  </span>
                ) : !isActive && resumeInfo?.hasProgress ? (
                  <span
                    aria-label="In progress"
                    className="w-1.5 h-1.5 shrink-0 bg-cyber-cyan shadow-[0_0_6px_rgba(0,240,255,0.8)]"
                  />
                ) : null}
              </>
            );

            if (isActive) {
              return (
                <div
                  key={`mobile-${targetId}`}
                  ref={activeMobileRef}
                  aria-current="page"
                  className="min-h-11 max-w-[220px] shrink-0 snap-start px-3.5 flex items-center gap-2 whitespace-nowrap clip-chip border border-neon-crimson bg-neon-crimson text-void-black font-bold shadow-[0_0_10px_rgba(255,0,60,0.45)]"
                >
                  {chipInner}
                </div>
              );
            }

            if (isUpcoming) {
              return (
                <div
                  key={`mobile-${targetId}`}
                  aria-disabled="true"
                  className="min-h-11 max-w-[220px] shrink-0 snap-start px-3.5 flex items-center gap-2 whitespace-nowrap clip-chip border border-outline-variant/30 bg-surface-container text-on-surface-variant opacity-40 cursor-not-allowed"
                >
                  {chipInner}
                </div>
              );
            }

            return (
              <Link
                key={`mobile-${targetId}`}
                href={`/watch/${targetId}/${targetEpisode}?lang=${effectiveLanguage}`}
                className="min-h-11 max-w-[220px] shrink-0 snap-start px-3.5 flex items-center gap-2 whitespace-nowrap clip-chip border border-outline-variant/50 bg-surface-container text-on-surface hover:border-cyber-cyan hover:text-cyber-cyan active:scale-95 transition-[transform,border-color,color] duration-200"
              >
                {chipInner}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Tablet & Desktop: scrollbar-free card swimlane with fade edges */}
      <div className="hidden sm:block relative">
        {canScrollLeft && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-linear-to-r from-void-black to-transparent z-20"
          />
        )}
        {canScrollRight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-linear-to-l from-void-black to-transparent z-20"
          />
        )}

        <div
          ref={desktopRailRef}
          className="flex gap-2.5 overflow-x-auto hide-scrollbar snap-x snap-mandatory scroll-smooth"
        >
          {seasons.map((season) => {
            const targetId = getSeasonTargetId(season);
            const isActive = isSeasonActive(
              season,
              currentAnimeId,
              currentMalId,
              currentRouteId
            );
            const isUpcoming = season.status === "NOT_YET_RELEASED";
            const title = getSeasonDisplayTitle(season);
            const coverUrl = season.coverImage.large || season.coverImage.extraLarge;
            const year = season.seasonYear ?? season.startDate?.year ?? null;
            const formatLabel = (season.format || "TV").replace("_", " ");

            const resumeInfo = mounted
              ? getAnimeResumeInfo(history[targetId], season.episodes ?? undefined)
              : null;
            const targetEpisode = resumeInfo?.hasProgress ? resumeInfo.episode : 1;

            const cardContent = (
              <>
                {coverUrl && (
                  <div aria-hidden="true" className="absolute inset-0 z-0">
                    <Image
                      src={coverUrl}
                      alt=""
                      fill
                      unoptimized
                      sizes="235px"
                      className="object-cover opacity-20"
                    />
                    <div className="absolute inset-0 bg-linear-to-r from-void-black/95 via-void-black/80 to-void-black/60" />
                  </div>
                )}

                <div className="relative z-10 flex flex-col justify-between gap-1.5 h-full p-3">
                  <div className="flex items-center justify-between gap-2 font-label-caps text-[10px] uppercase tracking-wider text-on-surface-variant">
                    <span className="truncate">
                      {formatLabel}
                      {year ? ` • ${year}` : ""}
                    </span>
                    <span className="shrink-0">
                      {isUpcoming
                        ? "UPCOMING"
                        : season.episodes
                          ? `${season.episodes} EP`
                          : "TBA"}
                    </span>
                  </div>

                  <span
                    className={`font-headline-md text-xs sm:text-sm leading-snug line-clamp-2 ${
                      isActive ? "text-white font-semibold" : "text-on-surface"
                    }`}
                  >
                    {title}
                  </span>

                  <div className="min-h-4 flex items-center gap-1.5 font-label-caps text-[10px] uppercase tracking-wider">
                    {isActive ? (
                      <>
                        <span className="w-1.5 h-1.5 bg-neon-crimson animate-pulse shadow-[0_0_8px_rgba(255,0,60,0.8)]" />
                        <span className="text-neon-crimson font-bold">PLAYING</span>
                      </>
                    ) : isUpcoming ? (
                      <span className="text-on-surface-variant/70">NOT AIRED</span>
                    ) : resumeInfo?.hasProgress ? (
                      <span className="text-cyber-cyan">
                        RESUME EP {resumeInfo.episode}
                      </span>
                    ) : (
                      <span className="text-on-surface-variant/60">WATCH EP 1</span>
                    )}
                  </div>
                </div>
              </>
            );

            if (isActive) {
              return (
                <div
                  key={`desktop-${targetId}`}
                  ref={activeDesktopRef}
                  aria-current="page"
                  className="relative min-w-[195px] max-w-[235px] shrink-0 snap-start overflow-hidden clip-corner border border-neon-crimson bg-neon-crimson/10 shadow-[0_0_12px_rgba(255,0,60,0.3)]"
                >
                  {cardContent}
                </div>
              );
            }

            if (isUpcoming) {
              return (
                <div
                  key={`desktop-${targetId}`}
                  aria-disabled="true"
                  className="relative min-w-[195px] max-w-[235px] shrink-0 snap-start overflow-hidden clip-corner border border-outline-variant/30 bg-surface-container opacity-45 cursor-not-allowed"
                >
                  {cardContent}
                </div>
              );
            }

            return (
              <Link
                key={`desktop-${targetId}`}
                href={`/watch/${targetId}/${targetEpisode}?lang=${effectiveLanguage}`}
                className="relative min-w-[195px] max-w-[235px] shrink-0 snap-start overflow-hidden clip-corner border border-outline-variant/40 bg-surface-container hover:border-cyber-cyan hover:bg-surface-container-high transition-[transform,border-color,background-color] duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:border-cyber-cyan"
              >
                {cardContent}
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
