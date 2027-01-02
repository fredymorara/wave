"use client";

import Image from "next/image";
import Link from "next/link";
import { Play, CalendarClock, ChevronLeft, ChevronRight } from "lucide-react";
import { useWatchStore, getAnimeResumeInfo } from "@/store/useWatchStore";
import { timeAgo } from "@/lib/timeAgo";
import { useMounted } from "@/hooks/useMounted";
import { useInViewOnce } from "@/hooks/useDeferredLoad";
import { HeroCarousel } from "@/components/home/HeroCarousel";
import { useMemo, useRef } from "react";
import { useRecentEpisodes, useSchedule, useTopThisWeek, useTrendingAnime } from "@/hooks/useAnime";
import { dedupeHeroAnime, type AniListAnime } from "@/lib/api/anilist";

interface HomeClientProps {
  initialHeroAnime?: AniListAnime[];
}

export default function HomeClient({ initialHeroAnime = [] }: HomeClientProps) {
  const {
    data: heroAnimeList = [],
    isError: isHeroError,
    refetch: refetchHero,
  } = useTrendingAnime(10, 1, initialHeroAnime);
  const { data: trendingAnime = [], isPending: isTrendingPending } = useTrendingAnime(15, 2);
  const { ref: scheduleSectionRef, isVisible: loadSchedule } = useInViewOnce<HTMLElement>("400px 0px", 1800);
  const { ref: topSectionRef, isVisible: loadTopThisWeek } = useInViewOnce<HTMLElement>("400px 0px", 2400);
  const { ref: recentSectionRef, isVisible: loadRecentEpisodes } = useInViewOnce<HTMLElement>("400px 0px", 3000);
  const { data: recentEpisodes = [], isPending: isRecentPending } = useRecentEpisodes(20, loadRecentEpisodes);
  const { data: topThisWeek = [], isPending: isTopPending } = useTopThisWeek(9, loadTopThisWeek);
  const { data: scheduleAnime = [], isPending: isSchedulePending } = useSchedule(15, loadSchedule);

  const uniqueHeroAnimeList = useMemo(
    () => dedupeHeroAnime(heroAnimeList).slice(0, 10),
    [heroAnimeList]
  );

  // Hydration safe store access
  const history = useWatchStore((state) => state.history);
  const mounted = useMounted();

  const trendingRef = useRef<HTMLDivElement>(null);
  const scheduleRef = useRef<HTMLDivElement>(null);

  const scroll = (ref: React.RefObject<HTMLDivElement | null>, direction: 'left' | 'right') => {
    if (ref.current) {
      const scrollAmount = direction === 'left' ? -600 : 600;
      ref.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const historyItems = Object.values(history).sort((a, b) => b.timestamp - a.timestamp).slice(0, 5);
  const renderRecentCard = (anime: (typeof recentEpisodes)[number], idx: number) => (
    <Link key={`recent-${anime.idMal || anime.id}-${idx}`} href={`/anime/${anime.idMal || anime.id}`} className="relative aspect-3/4 bg-surface-container rounded-none overflow-hidden group border border-outline-variant/25 hover:border-cyber-cyan transition-[transform,border-color] duration-200 active:scale-[0.98] block clip-corner">
      <Image
        src={anime.coverImage.large || anime.coverImage.extraLarge}
        alt={anime.title.english || anime.title.romaji || ""}
        fill
        unoptimized
        sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 20vw"
        decoding="async"
        className="absolute inset-0 object-cover opacity-85 group-hover:opacity-100 group-hover:scale-[1.03] transition-[transform,opacity] duration-300 ease-out z-0"
      />
      <div className="absolute top-2 right-2 bg-void-black/90 text-neon-crimson font-label-caps text-xs px-2 py-1 border border-neon-crimson/50 clip-chip z-10">
        {anime.averageScore ? (anime.averageScore / 10).toFixed(1) : "N/A"}
      </div>
      <div className="absolute inset-0 bg-linear-to-t from-void-black via-void-black/25 to-transparent opacity-90 z-0" />
      <div className="absolute bottom-0 left-0 w-full p-4 z-10">
        <h3 className="font-headline-lg text-[16px] text-white leading-tight line-clamp-2 group-hover:text-cyber-cyan transition-colors">
          {anime.title.english || anime.title.romaji}
        </h3>
        <span className="font-label-caps text-xs text-on-surface-variant mt-1 inline-block">
          {anime.format || "TV"}
        </span>
      </div>
    </Link>
  );

  return (
    <div className="relative flex flex-col min-h-screen overflow-x-clip bg-void-black">
      {/* Lightweight atmospheric glow (pure CSS gradient, zero blur pass) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-svh z-0 bg-[radial-gradient(ellipse_75%_45%_at_50%_0%,rgba(255,0,60,0.08),transparent_70%)]"
      />

      {/* Hero Section via AniList Banners */}
      {uniqueHeroAnimeList.length > 0 ? (
        <HeroCarousel animeList={uniqueHeroAnimeList} />
      ) : isHeroError ? (
        <div
          role="alert"
          className="flex h-125 w-full flex-col items-center justify-center gap-4 bg-surface-container px-6 text-center md:h-165"
        >
          <p className="font-label-caps text-sm tracking-widest text-on-surface-variant">
            Featured anime could not be loaded.
          </p>
          <button
            type="button"
            onClick={() => void refetchHero()}
            className="clip-chip border border-neon-crimson/60 px-4 py-2 font-label-caps text-xs text-neon-crimson transition-colors hover:bg-neon-crimson hover:text-void-black"
          >
            Try again
          </button>
        </div>
      ) : (
        <div
          aria-hidden="true"
          className="h-125 w-full bg-void-black md:h-165"
          style={{
            backgroundImage:
              "radial-gradient(ellipse at 70% 35%, rgba(0, 240, 255, 0.1), transparent 38%), radial-gradient(ellipse at 22% 78%, rgba(255, 0, 60, 0.1), transparent 42%), linear-gradient(180deg, #0b0b10, #020204)",
          }}
        />
      )}

      <div className="relative z-20 mt-4 sm:mt-2 md:mt-[-10svh] lg:mt-[-13svh] flex-1 space-y-10 md:space-y-12 pb-12">
        {/* Continue Watching Section */}
        {mounted && historyItems.length > 0 && (
          <section className="px-margin-mobile md:px-margin-desktop">
            <div className="flex justify-between items-center mb-stack-lg">
              <h2 className="font-headline-xl text-xl md:text-headline-xl text-on-surface uppercase border-l-4 border-cyber-cyan pl-3 flex items-center gap-2">
                Continue Watching
              </h2>
              <Link
                href="/continue-watching"
                className="font-label-caps text-xs text-cyber-cyan hover:text-white border border-cyber-cyan/40 hover:border-cyber-cyan px-3 py-1.5 clip-chip transition-[transform,border-color,color] duration-200 active:scale-95 flex items-center gap-1.5 group cursor-pointer"
              >
                <span>VIEW ALL</span>
                <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </div>
            <div className="flex overflow-x-auto snap-x snap-mandatory hide-scrollbar gap-gutter pb-2 md:pb-0 md:grid md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
              {historyItems.map((item, idx) => {
                const resume = getAnimeResumeInfo(item, item.max_episodes);
                const targetEp = resume.episode;
                const progressPct = resume.percentage;

                return (
                  <Link key={`history-${item.mal_id}-${idx}`} href={`/watch/${item.mal_id}/${targetEp}?lang=${item.language || "sub"}`} className="relative shrink-0 w-[78vw] sm:w-[46vw] md:w-auto snap-start aspect-video bg-surface-container overflow-hidden group border border-outline-variant/40 hover:border-cyber-cyan transition-[transform,border-color] duration-200 active:scale-[0.98] block clip-corner">
                    <Image 
                      src={item.image_url} 
                      alt={item.title} 
                      fill 
                      unoptimized
                      sizes="(max-width: 640px) 78vw, (max-width: 768px) 46vw, (max-width: 1280px) 25vw, 20vw"
                      decoding="async"
                      loading={idx === 0 ? "eager" : "lazy"}
                      className="object-cover opacity-75 md:opacity-65 group-hover:opacity-100 group-hover:scale-[1.03] transition-[transform,opacity] duration-300 ease-out z-0"
                    />
                    <div className="absolute inset-0 bg-linear-to-t from-void-black via-void-black/40 to-transparent z-0" />
                    <div className="absolute inset-0 flex items-center justify-center opacity-85 md:opacity-0 md:group-hover:opacity-100 transition-opacity z-10 bg-black/15 md:bg-black/20">
                      <div className="bg-neon-crimson/90 clip-corner p-3 drop-shadow-[0_0_10px_rgba(255,0,60,0.8)]">
                        <Play className="text-void-black w-6 h-6 fill-current ml-1" />
                      </div>
                    </div>
                    <div className="absolute bottom-0 left-0 p-4 z-10 w-full bg-linear-to-t from-void-black to-transparent">
                      <h3 className="font-headline-lg text-[16px] text-on-surface line-clamp-1 group-hover:text-cyber-cyan transition-colors">
                        {item.title}
                      </h3>
                      <div className="flex items-center justify-between font-label-caps text-label-caps text-on-surface-variant">
                        <span>
                          {resume.isCompleted
                            ? `Episode ${targetEp} • Completed`
                            : resume.isNextEpisode 
                            ? `Episode ${targetEp} • Up Next` 
                            : `Episode ${targetEp}${progressPct > 0 ? ` (${progressPct}%)` : ""}`}
                        </span>
                        {item.timestamp && (
                          <span className="text-xs text-on-surface-variant">
                            {timeAgo(item.timestamp)}
                          </span>
                        )}
                      </div>
                    </div>
                    {/* Progress Bar */}
                    {resume.isCompleted ? (
                      <div className="absolute bottom-0 left-0 h-1 bg-surface-container-high w-full z-20">
                        <div className="h-full bg-cyber-cyan w-full shadow-[0_0_8px_#00F0FF]" />
                      </div>
                    ) : !resume.isNextEpisode && item.time && item.duration ? (
                      <div className="absolute bottom-0 left-0 h-1 bg-surface-container-high w-full z-20">
                        <div 
                          className="h-full bg-neon-crimson shadow-[0_0_8px_#FF003C]" 
                          style={{ width: `${Math.min((item.time / item.duration) * 100, 100)}%` }} 
                        />
                      </div>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* Trending Now Row */}
        <section className="px-margin-mobile md:px-margin-desktop border-b border-outline-variant/10 pb-12 relative group/section">
          <div className="flex justify-between items-end mb-stack-lg">
            <h2 className="font-headline-xl text-xl md:text-headline-xl text-on-surface uppercase border-l-4 border-neon-crimson pl-3">
              Trending Now
            </h2>
            <div className="hidden md:flex gap-2">
              <button 
                type="button"
                onClick={() => scroll(trendingRef, 'left')}
                aria-label="Scroll trending anime left"
                className="bg-surface-container border border-outline-variant hover:border-cyber-cyan hover:text-cyber-cyan p-2 text-on-surface-variant transition-[transform,border-color,color] duration-200 active:scale-95 clip-corner cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button 
                type="button"
                onClick={() => scroll(trendingRef, 'right')}
                aria-label="Scroll trending anime right"
                className="bg-surface-container border border-outline-variant hover:border-cyber-cyan hover:text-cyber-cyan p-2 text-on-surface-variant transition-[transform,border-color,color] duration-200 active:scale-95 clip-corner cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
          
          <div ref={trendingRef} className="flex overflow-x-auto gap-gutter px-1 md:px-2 pb-4 snap-x snap-mandatory hide-scrollbar scroll-smooth">
            {isTrendingPending && trendingAnime.length === 0
              ? Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={`trending-skel-${idx}`}
                    aria-hidden="true"
                    className="relative shrink-0 w-36 sm:w-44 md:w-62.5 aspect-2/3 bg-surface-container border border-outline-variant/20 clip-corner animate-pulse"
                  />
                ))
              : trendingAnime?.map((anime, idx) => (
              <Link key={`trending-${anime.idMal || anime.id}-${idx}`} href={`/anime/${anime.idMal || anime.id}`} className="relative shrink-0 w-36 sm:w-44 md:w-62.5 aspect-2/3 bg-surface-container rounded-none overflow-hidden group snap-start border border-outline-variant/25 hover:border-neon-crimson transition-[transform,border-color] duration-200 active:scale-[0.98] block clip-corner">
                <Image 
                  src={anime.coverImage.large || anime.coverImage.extraLarge} 
                  alt={anime.title.english || anime.title.romaji || ""} 
                  fill 
                  unoptimized
                  sizes="(max-width: 640px) 144px, (max-width: 768px) 176px, 250px"
                  decoding="async"
                  loading={idx === 0 ? "eager" : "lazy"}
                  className="absolute inset-0 object-cover group-hover:scale-[1.03] transition-transform duration-300 ease-out z-0"
                />
                <div className="absolute top-0 left-0 bg-neon-crimson text-white font-label-caps text-sm font-bold px-3 py-1 z-10 clip-chip shadow-[0_0_10px_rgba(255,0,60,0.5)]">
                  #{idx + 1}
                </div>
                {anime.averageScore && (
                  <div className="absolute top-2 right-2 bg-void-black/90 text-cyber-cyan font-label-caps text-xs px-2 py-0.5 border border-cyber-cyan/40 clip-chip z-10">
                    {(anime.averageScore / 10).toFixed(1)}
                  </div>
                )}
                <div className="absolute inset-0 bg-linear-to-t from-void-black via-transparent to-transparent opacity-90 group-hover:opacity-100 transition-opacity z-0" />
                <div className="absolute bottom-0 left-0 w-full p-4 bg-linear-to-t from-void-black via-void-black/80 to-transparent pt-12 z-10">
                  <h3 className="font-headline-lg text-[18px] text-white leading-tight mb-1 truncate group-hover:text-neon-crimson transition-colors">
                    {anime.title.english || anime.title.romaji}
                  </h3>
                  <div className="flex gap-2 text-cyber-cyan font-label-caps text-xs truncate">
                    {anime.genres.slice(0,2).map((g, i, arr) => (
                      <span key={g}>
                        {g}{i < arr.length - 1 && " • "}
                      </span>
                    ))}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Schedule Section */}
        {(!loadSchedule || isSchedulePending || (scheduleAnime && scheduleAnime.length > 0)) && (
          <section ref={scheduleSectionRef} className="px-margin-mobile md:px-margin-desktop border-b border-outline-variant/10 pb-12 relative group/section [content-visibility:auto] [contain-intrinsic-size:auto_220px]">
            <div className="flex justify-between items-end mb-stack-lg gap-4">
              <h2 className="font-headline-xl text-xl md:text-headline-xl text-on-surface uppercase border-l-4 border-data-purple pl-3 flex items-center gap-3">
                <CalendarClock className="text-data-purple w-5 h-5 md:w-6 md:h-6" /> Airing Now
              </h2>
              <div className="flex items-center gap-2">
                <Link
                  href="/schedule"
                  className="hidden sm:inline-flex font-label-caps text-xs text-data-purple hover:text-white border border-data-purple/40 hover:border-data-purple px-3 py-2 clip-chip transition-[transform,border-color,color] duration-200 items-center gap-1.5 mr-1 cursor-pointer active:scale-95"
                >
                  <span>SCHEDULE</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
                <button
                  type="button"
                  aria-label="Scroll airing anime left"
                  onClick={() => scroll(scheduleRef, 'left')}
                  className="hidden md:flex bg-surface-container border border-outline-variant hover:border-data-purple hover:text-data-purple p-2 text-on-surface-variant transition-[transform,border-color,color] duration-200 active:scale-95 clip-corner cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  aria-label="Scroll airing anime right"
                  onClick={() => scroll(scheduleRef, 'right')}
                  className="hidden md:flex bg-surface-container border border-outline-variant hover:border-data-purple hover:text-data-purple p-2 text-on-surface-variant transition-[transform,border-color,color] duration-200 active:scale-95 clip-corner cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
            
            <div ref={scheduleRef} className="flex overflow-x-auto gap-gutter px-1 md:px-2 pb-4 snap-x snap-mandatory hide-scrollbar scroll-smooth">
              {(!loadSchedule || isSchedulePending) && scheduleAnime.length === 0
                ? Array.from({ length: 5 }).map((_, idx) => (
                    <div
                      key={`sched-skel-${idx}`}
                      aria-hidden="true"
                      className="shrink-0 w-60 md:w-70 h-22 md:h-24 bg-surface-container-low border border-outline-variant/20 clip-corner animate-pulse"
                    />
                  ))
                : scheduleAnime.map((anime, idx) => (
                <Link key={`schedule-${anime.idMal || anime.id}-${idx}`} href={`/anime/${anime.idMal || anime.id}`} className="relative shrink-0 w-60 md:w-70 h-22 md:h-24 bg-surface-container-low border border-outline-variant/30 flex items-center p-2.5 md:p-3 gap-3 md:gap-4 group hover:border-data-purple hover:bg-surface-container transition-[transform,border-color,background-color] duration-200 active:scale-[0.98] snap-start clip-corner">
                  <div className="relative w-16 h-full shrink-0 overflow-hidden">
                    <Image src={anime.coverImage.large} alt={anime.title.english || anime.title.romaji || ""} fill unoptimized sizes="64px" decoding="async" className="object-cover group-hover:scale-105 transition-transform duration-300 ease-out" />
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <h3 className="font-headline-lg text-[16px] text-white leading-tight truncate group-hover:text-cyber-cyan transition-colors">
                      {anime.title.english || anime.title.romaji}
                    </h3>
                    <p className="text-on-surface-variant font-label-caps text-xs mt-1 truncate">
                      {anime.nextAiringEpisode ? `EPISODE ${anime.nextAiringEpisode.episode} AIRING SOON` : 'SIMULCAST'}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Top Anime This Week (Expanded Bento Style) */}
        {(!loadTopThisWeek || isTopPending || (topThisWeek && topThisWeek.length > 0)) && (
          <section ref={topSectionRef} className="px-margin-mobile md:px-margin-desktop py-10 border-y border-outline-variant/15 [content-visibility:auto] [contain-intrinsic-size:auto_520px]">
            <h2 className="font-headline-xl text-xl md:text-headline-xl text-on-surface uppercase border-l-4 border-cyber-cyan pl-3 mb-stack-lg">
              Top Anime This Week
            </h2>
            {(!loadTopThisWeek || isTopPending) && topThisWeek.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-gutter">
                <div aria-hidden="true" className="md:col-span-2 md:row-span-2 aspect-square md:aspect-auto md:min-h-95 bg-surface-container border border-outline-variant/20 clip-corner animate-pulse" />
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div key={`top-skel-${idx}`} aria-hidden="true" className="aspect-4/3 bg-surface-container border border-outline-variant/20 clip-corner animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-gutter">
                {/* Large Feature Item (Takes up 2x2) */}
                <Link href={`/anime/${topThisWeek[0].idMal || topThisWeek[0].id}`} className="md:col-span-2 md:row-span-2 relative aspect-square md:aspect-auto md:min-h-95 bg-surface-container overflow-hidden group border border-outline-variant/25 hover:border-cyber-cyan transition-[transform,border-color] duration-200 active:scale-[0.99] block clip-corner">
                  <Image 
                    src={topThisWeek[0].bannerImage || topThisWeek[0].coverImage.extraLarge} 
                    alt={topThisWeek[0].title.english || topThisWeek[0].title.romaji || ""} 
                    fill 
                    unoptimized
                    sizes="(max-width: 768px) 100vw, 50vw"
                    decoding="async"
                    className="absolute inset-0 object-cover opacity-75 group-hover:opacity-100 group-hover:scale-105 transition-[transform,opacity] duration-500 ease-out z-0"
                  />
                  <div className="absolute inset-0 bg-linear-to-t from-void-black/95 via-void-black/30 to-transparent z-0" />
                  <div className="absolute bottom-0 left-0 w-full p-6 sm:p-8 flex justify-between items-end z-10 gap-4">
                    <div className="max-w-[80%]">
                      <span className="clip-chip bg-void-black/90 text-cyber-cyan font-label-caps text-xs px-3 py-1 uppercase border border-cyber-cyan/60 mb-3 inline-block">#1 This Week</span>
                      <h3 className="font-headline-lg text-2xl sm:text-3xl text-white leading-tight line-clamp-2 group-hover:text-cyber-cyan transition-colors">
                        {topThisWeek[0].title.english || topThisWeek[0].title.romaji}
                      </h3>
                      {topThisWeek[0].description && (
                        <p className="font-body-md text-on-surface-variant mt-2 line-clamp-2">
                          {topThisWeek[0].description
                            .replace(/<[^>]*>/g, " ")
                            .replace(/\s+/g, " ")
                            .replace(/(\(|<i>)?Source:.*$/i, "")
                            .trim()}
                        </p>
                      )}
                    </div>
                    <span aria-hidden="true" className="bg-void-black/80 p-4 border border-outline-variant clip-corner text-white group-hover:text-neon-crimson group-hover:border-neon-crimson group-hover:scale-110 transition-[transform,border-color,color] duration-200 shrink-0">
                      <Play className="w-7 h-7 sm:w-8 sm:h-8 fill-current" />
                    </span>
                  </div>
                </Link>
                
                {/* Grid Items */}
                {topThisWeek.slice(1, 9).map((anime, idx) => (
                  <Link key={`top-${anime.idMal || anime.id}-${idx}`} href={`/anime/${anime.idMal || anime.id}`} className="relative aspect-4/3 bg-surface-container overflow-hidden group border border-outline-variant/25 hover:border-neon-crimson transition-[transform,border-color] duration-200 active:scale-[0.98] block clip-corner">
                    <Image 
                      src={anime.coverImage.large || anime.coverImage.extraLarge} 
                      alt={anime.title.english || anime.title.romaji || ""} 
                      fill 
                      unoptimized
                      sizes="(max-width: 768px) 100vw, (max-width: 1024px) 33vw, 25vw"
                      decoding="async"
                      className="absolute inset-0 object-cover opacity-70 group-hover:opacity-95 group-hover:scale-105 transition-[transform,opacity] duration-300 ease-out z-0"
                    />
                    <div className="absolute top-2 left-2 bg-void-black/90 text-on-surface font-label-caps text-xs px-2 py-0.5 border border-outline-variant/50 clip-chip z-10">
                      #{idx + 2}
                    </div>
                    <div className="absolute inset-0 bg-linear-to-t from-void-black/90 via-void-black/20 to-transparent z-0" />
                    <div className="absolute bottom-0 left-0 p-4 z-10">
                      <h3 className="font-headline-lg text-[16px] text-white leading-tight line-clamp-2 group-hover:text-neon-crimson transition-colors">
                        {anime.title.english || anime.title.romaji}
                      </h3>
                      <span className="font-label-caps text-xs text-neon-crimson mt-1 inline-block">{anime.format || "TV"}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Recent Releases (Normal Grid) */}
        {(!loadRecentEpisodes || isRecentPending || (recentEpisodes && recentEpisodes.length > 0)) && (
          <section ref={recentSectionRef} className="px-margin-mobile md:px-margin-desktop py-4 [content-visibility:auto] [contain-intrinsic-size:auto_760px]">
            <div className="flex justify-between items-end mb-stack-lg">
              <h2 className="font-headline-xl text-xl md:text-headline-xl text-on-surface uppercase border-l-4 border-cyber-cyan pl-3">
                Recent Releases
              </h2>
              <Link
                href="/search"
                className="font-label-caps text-xs text-cyber-cyan hover:text-white border border-cyber-cyan/40 hover:border-cyber-cyan px-3 py-1.5 clip-chip transition-[transform,border-color,color] duration-200 flex items-center gap-1.5 group cursor-pointer active:scale-95"
              >
                <span>EXPLORE LIBRARY</span>
                <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </div>
            {(!loadRecentEpisodes || isRecentPending) && recentEpisodes.length === 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-gutter">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <div key={`recent-skel-${idx}`} aria-hidden="true" className="aspect-3/4 bg-surface-container border border-outline-variant/20 clip-corner animate-pulse" />
                ))}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-gutter md:hidden">
                  {recentEpisodes.slice(0, 16).map(renderRecentCard)}
                </div>
                <div className="hidden grid-cols-3 gap-gutter md:grid lg:hidden">
                  {recentEpisodes.slice(0, 15).map(renderRecentCard)}
                </div>
                <div className="hidden grid-cols-5 gap-gutter lg:grid">
                  {recentEpisodes.slice(0, 15).map(renderRecentCard)}
                </div>
              </>
            )}
          </section>
        )}
      </div>

    </div>
  );
}
