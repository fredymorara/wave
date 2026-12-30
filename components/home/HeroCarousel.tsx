/* eslint-disable @next/next/no-img-element */
"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { Play, ChevronLeft, ChevronRight } from "lucide-react";

import { useAnimeArtwork } from "@/hooks/useAnimeArtwork";
import { AniListAnime } from "@/lib/api/anilist";

interface HeroSideLogoProps {
  readonly anilistId?: number | null;
  readonly malId?: number | null;
  readonly title: string;
  readonly format?: string | null;
  readonly initialLogoUrl?: string | null;
}

function HeroSideLogo({
  anilistId,
  malId,
  title,
  format,
  initialLogoUrl,
}: HeroSideLogoProps) {
  const [failedUrl, setFailedUrl] = React.useState<string | null>(null);
  const hasInitialLogo = initialLogoUrl !== undefined;

  const { logoUrl: queriedLogoUrl } = useAnimeArtwork({
    anilistId,
    malId,
    title,
    format,
    enabled: !hasInitialLogo,
  });

  const logoUrl = hasInitialLogo ? initialLogoUrl : queriedLogoUrl;
  if (!logoUrl || failedUrl === logoUrl) return null;

  return (
    <img
      src={logoUrl}
      alt=""
      aria-hidden="true"
      decoding="async"
      onError={() => setFailedUrl(logoUrl)}
      className="block h-auto w-auto object-contain object-right-bottom drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)] max-h-24 max-w-[200px] lg:max-h-32 lg:max-w-[280px] xl:max-h-40 xl:max-w-[360px] 2xl:max-h-48 2xl:max-w-[440px]"
    />
  );
}

interface HeroCarouselProps {
  animeList: AniListAnime[];
  onActiveIndexChange?: (index: number) => void;
}

export function HeroCarousel({ animeList, onActiveIndexChange }: HeroCarouselProps) {
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [isPaused, setIsPaused] = React.useState(false);
  const [touchStart, setTouchStart] = React.useState<number | null>(null);
  const [touchEnd, setTouchEnd] = React.useState<number | null>(null);

  const safeActiveIndex = animeList.length > 0 ? activeIndex % animeList.length : 0;

  React.useEffect(() => {
    onActiveIndexChange?.(safeActiveIndex);
  }, [safeActiveIndex, onActiveIndexChange]);

  const slideDuration = 6000;
  const swipeThreshold = 50;

  // Auto-slide logic (pauses on hover/focus or reduced motion)
  React.useEffect(() => {
    if (!animeList || animeList.length < 2 || isPaused) return;
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let interval: ReturnType<typeof setInterval> | undefined;
    const startAutoplay = () => {
      if (interval) clearInterval(interval);
      if (!motionPreference.matches) {
        interval = setInterval(() => {
          setActiveIndex((prev) => (prev + 1) % animeList.length);
        }, slideDuration);
      }
    };

    startAutoplay();
    motionPreference.addEventListener("change", startAutoplay);
    return () => {
      if (interval) clearInterval(interval);
      motionPreference.removeEventListener("change", startAutoplay);
    };
  }, [animeList, isPaused]);

  // Touch handlers for lightweight swipe detection (single-finger, cancel-safe)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.targetTouches.length !== 1) {
      setTouchStart(null);
      setTouchEnd(null);
      return;
    }
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.targetTouches.length !== 1 || touchStart === null) return;
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const handleTouchCancel = () => {
    setTouchStart(null);
    setTouchEnd(null);
  };

  const handleTouchEnd = () => {
    if (touchStart !== null && touchEnd !== null) {
      const distance = touchStart - touchEnd;
      if (distance > swipeThreshold) {
        // Swiped left, go next
        setActiveIndex((prev) => (prev + 1) % animeList.length);
      } else if (distance < -swipeThreshold) {
        // Swiped right, go prev
        setActiveIndex((prev) => (prev === 0 ? animeList.length - 1 : prev - 1));
      }
    }
    setTouchStart(null);
    setTouchEnd(null);
  };

  const scrollPrev = () => {
    setActiveIndex((prev) => (prev === 0 ? animeList.length - 1 : prev - 1));
  };

  const scrollNext = () => {
    setActiveIndex((prev) => (prev + 1) % animeList.length);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      scrollPrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      scrollNext();
    }
  };

  if (!animeList || animeList.length === 0) return null;

  return (
    <div 
      className="relative z-10 w-full h-[72svh] sm:h-[78svh] md:h-[84svh] lg:h-[94svh] min-h-[480px] sm:min-h-[540px] max-h-[1040px] overflow-hidden group"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsPaused(false);
        }
      }}
      onKeyDown={handleKeyDown}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
    >
      {/* Absolute Layers for Crossfade */}
      {animeList.map((anime, index) => {
        const isActive = index === safeActiveIndex;
        const targetId = anime.idMal || anime.id;

        return (
          <div
            key={targetId || index}
            aria-hidden={!isActive}
            className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
              isActive ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
            }`}
          >
            {/* Background Image with Ken Burns & Soft Bottom Mask */}
            <div className="absolute inset-0 z-0 pointer-events-none hero-backdrop-mask">
              <Image
                src={anime.backdropUrl || anime.bannerImage || anime.coverImage.extraLarge}
                alt={anime.title.english || anime.title.romaji || "Anime"}
                fill
                priority={index === 0}
                className={`object-cover object-center opacity-85 md:opacity-80 origin-center ${isActive ? "animate-ken-burns" : ""}`}
                loading={isActive || index === 0 ? "eager" : "lazy"}
              />
              <div className="absolute inset-0 bg-linear-to-r from-void-black/90 via-void-black/40 to-transparent" />
              <div className="md:hidden absolute inset-0 bg-linear-to-t from-void-black via-void-black/45 to-transparent" />
              <div className="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-black/65 via-black/25 to-transparent" />
            </div>

            {/* Content with Sequential Staggers */}
            <div className="relative z-20 px-margin-mobile md:px-margin-desktop w-full h-full flex flex-col md:flex-row md:items-end md:justify-between gap-6 lg:gap-10 pt-20 pb-8 sm:pb-14 md:pb-[15svh] lg:pb-[18svh]">
              {/* Left Column: Badges, English Title, Genres, Synopsis, CTA */}
              <div className="flex flex-col justify-end min-w-0 max-w-xl lg:max-w-2xl">
                <div
                  className={`flex flex-wrap items-center gap-2 mb-stack-md transition-all duration-700 transform ${isActive ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`}
                  style={{ transitionDelay: '100ms' }}
                >
                  <span className="inline-block bg-void-black/85 backdrop-blur-md border border-neon-crimson text-neon-crimson font-label-caps text-label-caps px-3 py-1 uppercase tracking-widest clip-chip shadow-[0_0_12px_rgba(255,0,60,0.35)]">
                    #{index + 1} Trending
                  </span>
                  {anime.averageScore && (
                    <span className="inline-block bg-void-black/80 backdrop-blur-md border border-cyber-cyan/40 text-cyber-cyan font-label-caps text-label-caps px-2.5 py-1 uppercase tracking-wider clip-chip">
                      {(anime.averageScore / 10).toFixed(1)} SCORE
                    </span>
                  )}
                  {(anime.format || anime.seasonYear) && (
                    <span className="hidden sm:inline-block bg-void-black/75 backdrop-blur-md border border-outline-variant/50 text-on-surface font-label-caps text-label-caps px-2.5 py-1 uppercase tracking-wider clip-chip">
                      {[anime.format, anime.seasonYear].filter(Boolean).join(" • ")}
                    </span>
                  )}
                </div>

                <h1
                  className={`font-display-lg text-2xl sm:text-display-lg-mobile md:text-display-lg text-white leading-tight line-clamp-2 drop-shadow-[0_2px_18px_rgba(0,0,0,0.85)] mb-stack-md transition-all duration-500 transform ${isActive ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}
                  style={{ transitionDelay: '200ms' }}
                >
                  {anime.title.english || anime.title.romaji || "Anime"}
                </h1>

                <div
                  className={`flex flex-wrap gap-1.5 sm:gap-2 text-cyber-cyan font-label-caps text-xs sm:text-sm mb-stack-sm drop-shadow-md transition-all duration-700 transform ${isActive ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`}
                  style={{ transitionDelay: '300ms' }}
                >
                  {anime.genres.slice(0, 3).map((g) => (
                    <span key={g} className="px-2.5 py-1 bg-void-black/75 backdrop-blur-sm border border-cyber-cyan/30 clip-chip uppercase tracking-wider text-[11px] sm:text-xs">
                      {g}
                    </span>
                  ))}
                </div>

                {anime.description && (
                  <p
                    className={`font-body-lg text-sm sm:text-base md:text-body-lg text-on-surface/90 max-w-2xl mb-stack-md sm:mb-stack-lg drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] line-clamp-2 sm:line-clamp-3 transition-all duration-700 transform ${isActive ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`}
                    style={{ transitionDelay: '400ms' }}
                  >
                    {anime.description
                      .replace(/<[^>]*>/g, ' ')
                      .replace(/\s+/g, ' ')
                      .replace(/(\(|<i>)?Source:.*$/i, '')
                      .trim()}
                  </p>
                )}

                <div
                  className={`flex flex-wrap items-center gap-stack-md pr-28 sm:pr-0 transition-all duration-700 transform ${isActive ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`}
                  style={{ transitionDelay: '500ms' }}
                >
                  {targetId && (
                    <Link
                      href={`/anime/${targetId}`}
                      tabIndex={isActive ? 0 : -1}
                      className="group inline-flex items-center justify-center gap-2.5 bg-neon-crimson text-void-black font-label-caps text-xs sm:text-sm font-bold uppercase tracking-widest px-7 sm:px-9 py-3.5 sm:py-4 clip-corner hover:bg-white hover:shadow-[0_0_24px_rgba(255,0,60,0.65)] transition-all duration-200 active:scale-[0.97] border-none cursor-pointer"
                    >
                      <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-void-black group-hover:scale-110 transition-transform" />
                      WATCH NOW
                    </Link>
                  )}
                </div>
              </div>

              {/* Right Column: Decorative Title Logo (tablet/desktop/TV) */}
              <div
                className={`hidden md:flex flex-col items-end justify-end shrink-0 mb-24 lg:mb-28 pointer-events-none select-none transition-all duration-700 transform ${isActive ? "translate-y-0 opacity-95" : "translate-y-3 opacity-0"}`}
                style={{ transitionDelay: '250ms' }}
              >
                <HeroSideLogo
                  anilistId={anime.id}
                  malId={anime.idMal}
                  title={anime.title.english || anime.title.romaji || "Anime"}
                  format={anime.format}
                  initialLogoUrl={anime.logoUrl}
                />
              </div>
            </div>
          </div>
        );
      })}

      {/* Bottom-Right Hero Controls */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-end px-margin-mobile md:px-margin-desktop pb-8 sm:pb-14 md:pb-28 lg:pb-36">
        <div className="pointer-events-auto flex flex-col items-end gap-2 sm:gap-3">
          <div className="flex items-center gap-2" role="region" aria-label="Hero Carousel Navigation">
            <button
              type="button"
              onClick={scrollPrev}
              aria-label="Previous slide"
              className="h-11 w-11 flex items-center justify-center bg-surface-glass/80 border border-outline-variant/60 text-white/85 hover:text-cyber-cyan hover:border-cyber-cyan clip-corner transition-all duration-200 active:scale-95 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5 md:w-6 md:h-6" />
            </button>
            <button
              type="button"
              onClick={scrollNext}
              aria-label="Next slide"
              className="h-11 w-11 flex items-center justify-center bg-surface-glass/80 border border-outline-variant/60 text-white/85 hover:text-cyber-cyan hover:border-cyber-cyan clip-corner transition-all duration-200 active:scale-95 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5 md:w-6 md:h-6" />
            </button>
          </div>

          {animeList.length > 1 && (
            <div className="hidden sm:flex items-center gap-0.5 sm:gap-1" role="tablist" aria-label="Featured slides">
              {animeList.map((anime, index) => {
                const isSelected = index === safeActiveIndex;
                return (
                  <button
                    key={`dot-${anime.idMal || anime.id}-${index}`}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-label={`Slide ${index + 1}`}
                    onClick={() => setActiveIndex(index)}
                    className="group/dot flex h-11 min-w-5 items-center justify-center px-1 cursor-pointer active:scale-95"
                  >
                    <span
                      className={`block h-1.5 clip-chip transition-all duration-300 ${
                        isSelected
                          ? "w-8 bg-neon-crimson shadow-[0_0_10px_rgba(255,0,60,0.8)]"
                          : "w-2 bg-white/35 group-hover/dot:bg-white/70"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
