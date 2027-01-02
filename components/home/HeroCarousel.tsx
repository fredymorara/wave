/* eslint-disable @next/next/no-img-element */
"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { Play, ChevronLeft, ChevronRight } from "lucide-react";

import { useAnimeArtwork } from "@/hooks/useAnimeArtwork";
import { AniListAnime } from "@/lib/api/anilist";
import { getTmdbSrcSet } from "@/lib/utils/imageVariants";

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
      srcSet={getTmdbSrcSet(logoUrl, "logo")}
      sizes="(max-width: 1024px) 200px, (max-width: 1280px) 280px, (max-width: 1536px) 360px, 440px"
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
  const [leavingIndex, setLeavingIndex] = React.useState<number | null>(null);
  const [isPaused, setIsPaused] = React.useState(false);
  const [isInView, setIsInView] = React.useState(true);
  const [isDocumentVisible, setIsDocumentVisible] = React.useState(true);

  const heroRef = React.useRef<HTMLDivElement>(null);
  const activeIndexRef = React.useRef(0);
  const touchStartRef = React.useRef<number | null>(null);
  const touchEndRef = React.useRef<number | null>(null);
  const touchStartYRef = React.useRef<number | null>(null);
  const touchEndYRef = React.useRef<number | null>(null);
  const leavingTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const len = animeList.length;
  const safeActiveIndex = len > 0 ? activeIndex % len : 0;

  React.useEffect(() => {
    activeIndexRef.current = safeActiveIndex;
    onActiveIndexChange?.(safeActiveIndex);
  }, [safeActiveIndex, onActiveIndexChange]);

  const goToSlide = React.useCallback(
    (nextIdx: number) => {
      if (len === 0) return;
      const current = activeIndexRef.current % len;
      const normalized = ((nextIdx % len) + len) % len;
      if (current === normalized) return;

      activeIndexRef.current = normalized;
      setLeavingIndex(current);
      setActiveIndex(normalized);
      if (leavingTimeoutRef.current) clearTimeout(leavingTimeoutRef.current);
      leavingTimeoutRef.current = setTimeout(() => {
        setLeavingIndex(null);
      }, 1050);
    },
    [len]
  );

  React.useEffect(() => {
    return () => {
      if (leavingTimeoutRef.current) clearTimeout(leavingTimeoutRef.current);
    };
  }, []);

  // Pause autoplay & Ken Burns when hero scrolls off-screen
  React.useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsInView(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Pause autoplay & Ken Burns when browser tab is hidden
  React.useEffect(() => {
    const handleVisibility = () => {
      setIsDocumentVisible(document.visibilityState === "visible");
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  const slideDuration = 6000;
  const swipeThreshold = 50;

  // Auto-slide logic (pauses on hover/focus, off-screen, hidden tab, or reduced motion)
  React.useEffect(() => {
    if (len < 2 || isPaused || !isInView || !isDocumentVisible) return;
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let interval: ReturnType<typeof setInterval> | undefined;
    const startAutoplay = () => {
      if (interval) clearInterval(interval);
      if (!motionPreference.matches) {
        interval = setInterval(() => {
          goToSlide(activeIndexRef.current + 1);
        }, slideDuration);
      }
    };

    startAutoplay();
    motionPreference.addEventListener("change", startAutoplay);
    return () => {
      if (interval) clearInterval(interval);
      motionPreference.removeEventListener("change", startAutoplay);
    };
  }, [len, isPaused, isInView, isDocumentVisible, goToSlide]);

  // Zero-re-render touch swipe handlers (single-finger, vertical-scroll safe)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.targetTouches.length !== 1) {
      touchStartRef.current = null;
      touchEndRef.current = null;
      touchStartYRef.current = null;
      touchEndYRef.current = null;
      return;
    }
    touchEndRef.current = null;
    touchEndYRef.current = null;
    touchStartRef.current = e.targetTouches[0].clientX;
    touchStartYRef.current = e.targetTouches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.targetTouches.length !== 1 || touchStartRef.current === null) return;
    touchEndRef.current = e.targetTouches[0].clientX;
    touchEndYRef.current = e.targetTouches[0].clientY;
  };

  const handleTouchCancel = () => {
    touchStartRef.current = null;
    touchEndRef.current = null;
    touchStartYRef.current = null;
    touchEndYRef.current = null;
  };

  const handleTouchEnd = () => {
    const startX = touchStartRef.current;
    const endX = touchEndRef.current;
    const startY = touchStartYRef.current;
    const endY = touchEndYRef.current;
    if (startX !== null && endX !== null) {
      const dx = startX - endX;
      const dy = startY !== null && endY !== null ? startY - endY : 0;
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > swipeThreshold) {
          goToSlide(safeActiveIndex + 1);
        } else if (dx < -swipeThreshold) {
          goToSlide(safeActiveIndex - 1);
        }
      }
    }
    touchStartRef.current = null;
    touchEndRef.current = null;
    touchStartYRef.current = null;
    touchEndYRef.current = null;
  };

  const scrollPrev = () => goToSlide(safeActiveIndex - 1);
  const scrollNext = () => goToSlide(safeActiveIndex + 1);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      scrollPrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      scrollNext();
    }
  };

  if (!animeList || len === 0) return null;

  const prevIndex = (safeActiveIndex - 1 + len) % len;
  const nextIndex = (safeActiveIndex + 1) % len;
  const canAnimate = isInView && isDocumentVisible;

  return (
    <div 
      ref={heroRef}
      className="relative z-10 w-full h-[64svh] sm:h-[78svh] md:h-[84svh] lg:h-[94svh] min-h-[420px] sm:min-h-[540px] max-h-[1040px] overflow-hidden group"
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
      {/* Only mount active, leaving, and adjacent preloaded slides (<= 4 in DOM) */}
      {animeList.map((anime, index) => {
        const isActive = index === safeActiveIndex;
        const shouldMount =
          isActive ||
          index === leavingIndex ||
          index === prevIndex ||
          index === nextIndex;

        if (!shouldMount) return null;

        const targetId = anime.idMal || anime.id;
        const heroImageSrc =
          anime.backdropUrl ||
          anime.bannerImage ||
          anime.coverImage.extraLarge ||
          anime.coverImage.large ||
          "";

        return (
          <div
            key={targetId || index}
            aria-hidden={!isActive}
            className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
              isActive ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
            }`}
          >
            {/* Background Image with Ken Burns & Clear -> Translucent -> Dark Fade */}
            <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
              {heroImageSrc && (
                <Image
                  src={heroImageSrc}
                  alt={anime.title.english || anime.title.romaji || "Anime"}
                  fill
                  sizes="100vw"
                  decoding="async"
                  priority={index === 0}
                  className={`object-cover object-center opacity-88 md:opacity-84 origin-center ${isActive && canAnimate ? "animate-ken-burns" : ""}`}
                  loading={index === 0 ? undefined : isActive ? "eager" : "lazy"}
                />
              )}
              <div className="absolute inset-0 bg-linear-to-r from-void-black/90 via-void-black/40 to-transparent" />
              <div className="md:hidden absolute inset-0 bg-linear-to-t from-void-black via-void-black/45 to-transparent" />
              <div className="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-void-black/65 via-void-black/25 to-transparent" />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(to bottom, rgba(2,2,4,0) 0%, rgba(2,2,4,0) 38%, rgba(2,2,4,0.28) 58%, rgba(2,2,4,0.68) 76%, rgba(2,2,4,0.92) 90%, #020204 100%)",
                }}
              />
            </div>

            {/* Content with Sequential Staggers */}
            <div className="relative z-20 px-margin-mobile md:px-margin-desktop w-full h-full flex flex-col justify-end md:flex-row md:items-end md:justify-between gap-6 lg:gap-10 pt-20 pb-8 sm:pb-14 md:pb-[15svh] lg:pb-[18svh]">
              {/* Left Column: Badges, English Title, Genres, Synopsis, CTA */}
              <div className="flex flex-col justify-end min-w-0 max-w-xl lg:max-w-2xl">
                <div
                  className={`flex flex-wrap items-center gap-2 mb-stack-md transition-[transform,opacity] duration-500 ease-out transform-gpu ${isActive ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`}
                  style={{ transitionDelay: '100ms' }}
                >
                  <span className="inline-block bg-void-black/90 border border-neon-crimson text-neon-crimson font-label-caps text-label-caps px-3 py-1 uppercase tracking-widest clip-chip shadow-[0_0_12px_rgba(255,0,60,0.35)]">
                    #{index + 1} Trending
                  </span>
                  {anime.averageScore && (
                    <span className="inline-block bg-void-black/90 border border-cyber-cyan/40 text-cyber-cyan font-label-caps text-label-caps px-2.5 py-1 uppercase tracking-wider clip-chip">
                      {(anime.averageScore / 10).toFixed(1)} SCORE
                    </span>
                  )}
                  {(anime.format || anime.seasonYear) && (
                    <span className="hidden sm:inline-block bg-void-black/90 border border-outline-variant/50 text-on-surface font-label-caps text-label-caps px-2.5 py-1 uppercase tracking-wider clip-chip">
                      {[anime.format, anime.seasonYear].filter(Boolean).join(" • ")}
                    </span>
                  )}
                </div>

                <h1
                  className={`font-display-lg text-2xl sm:text-display-lg-mobile md:text-display-lg text-white leading-tight line-clamp-2 drop-shadow-[0_2px_18px_rgba(0,0,0,0.85)] mb-stack-md transition-[transform,opacity] duration-500 ease-out transform-gpu ${isActive ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}
                  style={{ transitionDelay: '200ms' }}
                >
                  {anime.title.english || anime.title.romaji || "Anime"}
                </h1>

                <div
                  className={`flex flex-wrap gap-1.5 sm:gap-2 text-cyber-cyan font-label-caps text-xs sm:text-sm mb-stack-sm drop-shadow-md transition-[transform,opacity] duration-500 ease-out transform-gpu ${isActive ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`}
                  style={{ transitionDelay: '300ms' }}
                >
                  {anime.genres.slice(0, 3).map((g) => (
                    <span key={g} className="px-2.5 py-1 bg-void-black/90 border border-cyber-cyan/30 clip-chip uppercase tracking-wider text-[11px] sm:text-xs">
                      {g}
                    </span>
                  ))}
                </div>

                {anime.description && (
                  <p
                    className={`font-body-lg text-sm sm:text-base md:text-body-lg text-on-surface/90 max-w-2xl mb-stack-md sm:mb-stack-lg drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] line-clamp-2 sm:line-clamp-3 transition-[transform,opacity] duration-500 ease-out transform-gpu ${isActive ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`}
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
                  className={`flex flex-wrap items-center gap-stack-md pr-28 sm:pr-0 transition-[transform,opacity] duration-500 ease-out transform-gpu ${isActive ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`}
                  style={{ transitionDelay: '500ms' }}
                >
                  {targetId && (
                    <Link
                      href={`/anime/${targetId}`}
                      tabIndex={isActive ? 0 : -1}
                      className="group inline-flex items-center justify-center gap-2.5 bg-neon-crimson text-void-black font-label-caps text-xs sm:text-sm font-bold uppercase tracking-widest px-7 sm:px-9 py-3.5 sm:py-4 clip-corner hover:bg-white transition-[transform,background-color,color] duration-200 active:scale-[0.97] border-none cursor-pointer"
                    >
                      <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-void-black group-hover:scale-110 transition-transform duration-200" />
                      WATCH NOW
                    </Link>
                  )}
                </div>
              </div>

              {/* Right Column: Decorative Title Logo (tablet/desktop/TV) */}
              <div
                className={`hidden md:flex flex-col items-end justify-end shrink-0 mb-24 lg:mb-28 pointer-events-none select-none transition-[transform,opacity] duration-500 ease-out transform-gpu ${isActive ? "translate-y-0 opacity-95" : "translate-y-3 opacity-0"}`}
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
              className="h-11 w-11 flex items-center justify-center bg-surface-glass/80 border border-outline-variant/60 text-white/85 hover:text-cyber-cyan hover:border-cyber-cyan clip-corner transition-[transform,border-color,color] duration-200 active:scale-95 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5 md:w-6 md:h-6" />
            </button>
            <button
              type="button"
              onClick={scrollNext}
              aria-label="Next slide"
              className="h-11 w-11 flex items-center justify-center bg-surface-glass/80 border border-outline-variant/60 text-white/85 hover:text-cyber-cyan hover:border-cyber-cyan clip-corner transition-[transform,border-color,color] duration-200 active:scale-95 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5 md:w-6 md:h-6" />
            </button>
          </div>

          {len > 1 && (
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
                    onClick={() => goToSlide(index)}
                    className="group/dot flex h-11 min-w-5 items-center justify-center px-1 cursor-pointer active:scale-95"
                  >
                    <span
                      className={`block h-1.5 clip-chip transition-[width,background-color] duration-300 ${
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
