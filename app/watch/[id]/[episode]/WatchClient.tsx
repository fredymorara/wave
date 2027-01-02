"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState, useRef, useMemo, useCallback, useSyncExternalStore } from "react";
import { ArrowLeft, MessageSquare, Mic, FastForward, Server, RotateCcw } from "lucide-react";
import { useAnimeDetails, useAnimeSeasons } from "@/hooks/useAnime";
import { SeasonSelector } from "@/components/watch/SeasonSelector";
import { type AniListAnime, isSafeAnime } from "@/lib/api/anilist";
import { sanitizeAnimeHtml } from "@/lib/utils/sanitizeHtml";
import { RouteLoading } from "@/components/ui/RouteLoading";
import { RouteLoadError } from "@/components/ui/RouteLoadError";
import { AnimeTitleLogo } from "@/components/ui/AnimeTitleLogo";
import { useAnimePageMetadata } from "@/hooks/useAnimePageMetadata";
import { useWatchStore } from "@/store/useWatchStore";
import { WatchlistButton } from "@/components/watchlist/WatchlistButton";
import { CommentsSection } from "@/components/comments/CommentsSection";
import {
  buildEmbedUrl,
  ANIPM_ORIGIN,
  ANIPM_FAILOVER_CODES,
  type StreamSource,
  type IdProvider,
} from "@/lib/player/sources";

const PREFERRED_SOURCE_KEY = "wave:preferred-source";
let memoryPreferredSource: StreamSource | null = null;

function subscribePreferredSource(callback: () => void) {
  window.addEventListener("wave-preferred-source-change", callback);
  return () => window.removeEventListener("wave-preferred-source-change", callback);
}

function getPreferredSourceSnapshot(): StreamSource {
  if (memoryPreferredSource) return memoryPreferredSource;
  try {
    const stored = sessionStorage.getItem(PREFERRED_SOURCE_KEY);
    if (stored === "anipm" || stored === "megaplay") {
      return stored;
    }
  } catch {
    // ignore storage errors
  }
  return "anipm";
}

function getPreferredSourceServerSnapshot(): StreamSource {
  return "anipm";
}

import { useSearchParams, useRouter } from "next/navigation";

function getDubTooltip(isDubAvailable: boolean, dubCount?: number | null): string {
  if (isDubAvailable) return "Switch to DUB audio";
  if (dubCount && dubCount > 0) return `Dub only available up to Episode ${dubCount}`;
  return "Dub not available for this episode";
}

function calculateBaseWatchEpisodes(anime: AniListAnime | undefined, counts: { is_sub: number | null } | null, epNum: number): number {
  if (!anime || anime.status === 'NOT_YET_RELEASED') return 0;
  if (anime.nextAiringEpisode) {
    return Math.max(0, anime.nextAiringEpisode.episode - 1);
  }
  if (anime.status === 'RELEASING') {
    if (counts?.is_sub) return counts.is_sub;
    if (anime.episodes) return anime.episodes;
    if (anime.startDate?.year && anime.startDate?.month) {
      const start = new Date(anime.startDate.year, anime.startDate.month - 1, anime.startDate.day || 1);
      const elapsedWeeks = Math.floor((Date.now() - start.getTime()) / (7 * 24 * 60 * 60 * 1000));
      return Math.max(1, Math.min(elapsedWeeks + 1, 2000));
    }
    return epNum || 12;
  }
  return anime.episodes || counts?.is_sub || 0;
}

function getApplicableWatchEpisodes(
  baseEpisodes: number,
  anime: AniListAnime | undefined,
  counts: { is_sub: number | null, is_dub: number | null } | null,
  effectiveLanguage: "sub" | "dub",
  epNum: number
): number {
  let finalNum = baseEpisodes;
  if (counts) {
    const limit = effectiveLanguage === "dub" ? counts.is_dub : counts.is_sub;
    if (limit !== null && limit !== undefined && limit > 0) {
      if (anime?.nextAiringEpisode) {
        finalNum = Math.min(baseEpisodes, limit);
      } else if (anime?.status === 'FINISHED' && anime.episodes) {
        finalNum = Math.min(anime.episodes, limit);
      } else {
        finalNum = limit;
      }
    } else if (effectiveLanguage === "dub") {
      finalNum = 0;
    }
  }

  if (finalNum === 0 && epNum && anime?.status !== 'NOT_YET_RELEASED') {
    return epNum;
  }
  return finalNum;
}

function useEpisodeCounts(id: string, malId?: number | null, aniId?: number | null) {
  const [countsState, setCountsState] = useState<{
    key: string;
    data: { is_sub: number | null; is_dub: number | null } | null;
  } | null>(null);
  const [loadedRequestKey, setLoadedRequestKey] = useState<string | null>(null);
  const requestKey = `${id}:${malId ?? ""}:${aniId ?? ""}`;

  useEffect(() => {
    let isMounted = true;
    if (!malId && !aniId) {
      return () => { isMounted = false; };
    }

    async function fetchCounts() {
      try {
        const queryParams = new URLSearchParams();
        if (malId) queryParams.set('malId', String(malId));
        if (aniId) queryParams.set('aniId', String(aniId));
        const qs = queryParams.toString();
        const url = `/api/episodes/${id}${qs ? `?${qs}` : ''}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
        if (res.ok) {
          const data = (await res.json()) as { is_sub?: number | null; is_dub?: number | null };
          if (isMounted) {
            if (data && (typeof data.is_sub === 'number' || typeof data.is_dub === 'number' || data.is_sub !== undefined)) {
              setCountsState({
                key: requestKey,
                data: { is_sub: data.is_sub ?? null, is_dub: data.is_dub ?? null },
              });
            }
          }
        }
      } catch (err) {
        console.error("Failed to fetch episode counts", err);
      } finally {
        if (isMounted) setLoadedRequestKey(requestKey);
      }
    }
    void fetchCounts();
    return () => { isMounted = false; };
  // Re-fetch when anime IDs resolve (they arrive after initial render via useAnimeDetails)
  }, [id, malId, aniId, requestKey]);

  return {
    counts: countsState?.key === requestKey ? countsState.data : null,
    isLoading: Boolean(malId || aniId) && loadedRequestKey !== requestKey,
  };
}

function usePlayerEvents(
  id: string,
  episode: string,
  activeSource: StreamSource,
  provider: IdProvider,
  autoNext: boolean,
  onMegaplayAniError: () => void,
  onAniPmFailover: (reason: string) => void,
  onAniPmDubAvailability: (available: boolean) => void,
  updateProgress: (id: string, time: number, duration: number) => void
) {
  const hasTriggeredRef = useRef(false);
  const hasNativeAniPmRef = useRef(false);
  // Timestamp of the last megaplay-complete dispatch — prevents rapid-fire cascade
  // from the preserved iframe emitting trailing events on the new episode.
  const lastTriggerTimeRef = useRef(0);
  const TRIGGER_COOLDOWN_MS = 4000;

  // Reset completion trigger on anime id, episode, or source changes.
  // Critical: the iframe is keyed only on source+provider+language (no episode) to preserve
  // fullscreen, so the same iframe element lives on across episode navigation.
  // Without resetting here, the old episode's trailing 'ended' fires on the new episode.
  useEffect(() => {
    hasTriggeredRef.current = false;
    hasNativeAniPmRef.current = false;
  }, [id, episode, activeSource]);

  useEffect(() => {
    function maybeTriggerNearEndAutoNext(time: number, duration: number) {
      const now = Date.now();
      if (
        autoNext &&
        !hasTriggeredRef.current &&
        now - lastTriggerTimeRef.current > TRIGGER_COOLDOWN_MS &&
        duration > 20 &&
        time >= duration - 1.5
      ) {
        hasTriggeredRef.current = true;
        lastTriggerTimeRef.current = now;
        window.dispatchEvent(new CustomEvent('megaplay-complete'));
      }
    }

    function triggerCompleteAutoNext() {
      window.dispatchEvent(new CustomEvent('wave-sync-progress'));
      const now = Date.now();
      if (
        autoNext &&
        !hasTriggeredRef.current &&
        now - lastTriggerTimeRef.current > TRIGGER_COOLDOWN_MS
      ) {
        hasTriggeredRef.current = true;
        lastTriggerTimeRef.current = now;
        window.dispatchEvent(new CustomEvent('megaplay-complete'));
      }
    }

    function handleMessage(event: MessageEvent) {
      if (activeSource === "anipm" && event.origin !== ANIPM_ORIGIN) return;
      if (activeSource === "megaplay" && event.origin === ANIPM_ORIGIN) return;

      let data = event.data;
      if (typeof data === "string") {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }

      if (!data || typeof data !== "object") return;

      if (activeSource === "anipm" && data.ns === "anipm.player") {
        hasNativeAniPmRef.current = true;

        if (data.id === 1 && data.ok && data.result?.state?.availability) {
          onAniPmDubAvailability(Boolean(data.result.state.availability.dub));
        }

        if (data.event === "ready" && data.data?.availability) {
          onAniPmDubAvailability(Boolean(data.data.availability.dub));
        } else if (data.event === "error") {
          const code = String(data.data?.code ?? "");
          if (ANIPM_FAILOVER_CODES.has(code)) {
            onAniPmFailover(code);
          }
        } else if (data.event === "timeupdate") {
          const time = Number(data.data?.currentTime ?? 0);
          const duration = Number(data.data?.duration ?? 0);
          if (duration > 0 && time > 0) {
            updateProgress(id, time, duration);
            maybeTriggerNearEndAutoNext(time, duration);
          }
        } else if (data.event === "pause") {
          window.dispatchEvent(new CustomEvent('wave-sync-progress'));
        } else if (data.event === "ended") {
          triggerCompleteAutoNext();
        }
        return;
      }

      if (activeSource === "anipm" && hasNativeAniPmRef.current && data.channel === "megacloud") {
        return;
      }

      if (data.event === "error") {
        if (activeSource === "megaplay" && provider === "ani") {
          console.log("Stream error on ani provider, silently switching to mal...");
          onMegaplayAniError();
        }
      } else if (data.event === "time" || data.event === "timeupdate" || data.event === "CURRENT_TIME") {
        const time = Number(data.time ?? data.position ?? 0);
        const duration = Number(data.duration ?? 0);
        if (duration > 0 && time > 0) {
          updateProgress(id, time, duration);
          maybeTriggerNearEndAutoNext(time, duration);
        }
      } else if (data.event === "pause" || data.event === "paused" || data.event === "STOP") {
        window.dispatchEvent(new CustomEvent('wave-sync-progress'));
      } else if (data.event === "complete" || data.event === "ended") {
        triggerCompleteAutoNext();
      }
    }

    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
      window.dispatchEvent(new CustomEvent('wave-sync-progress'));
    };
  }, [
    activeSource,
    provider,
    id,
    episode,
    updateProgress,
    autoNext,
    onMegaplayAniError,
    onAniPmFailover,
    onAniPmDubAvailability,
  ]);
}

function useAutoNextEpisode(
  id: string,
  episode: string,
  maxAvailableEpisodes: number,
  effectiveLanguage: "sub" | "dub",
  counts: { is_dub: number | null } | null
) {
  const router = useRouter();

  useEffect(() => {
    let triggered = false;

    function handleAutoNext() {
      if (triggered) return;

      const currentEpNum = Number.parseInt(episode, 10);
      const nextEpNum = currentEpNum + 1;

      if (!Number.isNaN(currentEpNum)) {
        // If we have a known upper episode limit, do not advance past the series/season finale
        if (maxAvailableEpisodes > 0 && nextEpNum > maxAvailableEpisodes) {
          return;
        }

        triggered = true;

        let targetLang = effectiveLanguage;
        // If current stream is dub but next episode only has sub available, auto-switch to sub
        if (effectiveLanguage === "dub" && counts?.is_dub !== null && counts?.is_dub !== undefined && counts.is_dub < nextEpNum) {
          targetLang = "sub";
        }
        router.push(`/watch/${id}/${nextEpNum}?lang=${targetLang}`);
      }
    }

    window.addEventListener('megaplay-complete', handleAutoNext);
    return () => window.removeEventListener('megaplay-complete', handleAutoNext);
  }, [episode, maxAvailableEpisodes, effectiveLanguage, counts, id, router]);
}

interface WatchClientProps {
  readonly id: string;
  readonly episode: string;
}

export default function WatchClient({ id, episode }: WatchClientProps) {
  const searchParams = useSearchParams();
  const initLang = searchParams.get("lang") === "dub" ? "dub" : "sub";

  const { data: anime, isLoading: isAnimeLoading, isError, refetch } = useAnimeDetails(id);
  const { seasons } = useAnimeSeasons(anime);
  useAnimePageMetadata(anime, episode);
  // Pass both MAL ID and AniList ID so the API can find the Anikoto row regardless of
  // which ID variant was used when syncing the database.
  const { counts } = useEpisodeCounts(id, anime?.idMal, anime?.id);
  const addToHistory = useWatchStore((state) => state.addToHistory);
  const updateProgress = useWatchStore((state) => state.updateProgress);

  const preferredSource = useSyncExternalStore(
    subscribePreferredSource,
    getPreferredSourceSnapshot,
    getPreferredSourceServerSnapshot
  );

  const [language, setLanguage] = useState<"sub" | "dub">(initLang);
  const [autoNext, setAutoNext] = useState(true);
  const [failoverState, setFailoverState] = useState<{ key: string; reason: string } | null>(null);
  const [megaplayFailedKey, setMegaplayFailedKey] = useState<string | null>(null);
  const [anipmDubState, setAnipmDubState] = useState<{ key: string; available: boolean } | null>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const failoverKey = `${id}:${episode}:${language}`;
  const isFailoverActive = preferredSource === "anipm" && failoverState?.key === failoverKey;
  const activeSource: StreamSource = isFailoverActive ? "megaplay" : preferredSource;

  const dubKey = `${id}:${episode}`;
  const anipmDubAvailable = anipmDubState?.key === dubKey ? anipmDubState.available : null;

  const streamKey = `${id}:${episode}:${activeSource}`;
  const streamFailed = megaplayFailedKey === streamKey;

  const hasDistinctAniId = Boolean(anime?.id && anime?.idMal && anime.id !== anime.idMal);
  const provider: IdProvider =
    activeSource === "anipm"
      ? (anime?.id ? "ani" : "mal")
      : (hasDistinctAniId && !streamFailed ? "ani" : "mal");

  const epNum = Number.parseInt(episode, 10) || 1;
  const isDubAvailable =
    (counts?.is_dub !== null && counts?.is_dub !== undefined && counts.is_dub >= epNum) ||
    (activeSource === "anipm" && anipmDubAvailable === true);
  const effectiveLanguage = (language === "dub" && !isDubAvailable) ? "sub" : language;

  const selectSource = useCallback((source: StreamSource) => {
    setFailoverState(null);
    memoryPreferredSource = source;
    try {
      sessionStorage.setItem(PREFERRED_SOURCE_KEY, source);
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new Event("wave-preferred-source-change"));
  }, []);

  const handleMegaplayAniError = useCallback(() => {
    setMegaplayFailedKey(streamKey);
  }, [streamKey]);

  const handleAniPmFailover = useCallback((reason: string) => {
    setFailoverState({ key: failoverKey, reason });
  }, [failoverKey]);

  const handleAniPmDubAvailability = useCallback((available: boolean) => {
    setAnipmDubState({ key: dubKey, available });
  }, [dubKey]);

  const handleIframeLoad = useCallback(() => {
    if (activeSource === "anipm") {
      iframeRef.current?.contentWindow?.postMessage(
        { ns: "anipm.player", v: 1, id: 1, cmd: "hello" },
        ANIPM_ORIGIN
      );
    }
  }, [activeSource]);

  const initialStartSeconds = useMemo(() => {
    const saved = useWatchStore.getState().history[String(id)];
    if (!saved || String(saved.episode) !== String(episode)) return 0;
    const t = Math.floor(saved.time || 0);
    const d = Math.floor(saved.duration || 0);
    if (t < 5) return 0;
    if (d > 0 && t / d >= 0.95) return 0;
    return t;
  }, [id, episode]);

  const [selectedChunk, setSelectedChunk] = useState<{ id: string; ep: string; chunk: number } | null>(null);
  const activeChunk = (selectedChunk?.id === id && selectedChunk?.ep === episode)
    ? selectedChunk.chunk
    : Math.floor(Math.max(0, epNum - 1) / 100);

  const baseEpisodes = calculateBaseWatchEpisodes(anime, counts, epNum);
  const finalNumEpisodes = getApplicableWatchEpisodes(baseEpisodes, anime, counts, effectiveLanguage, epNum);
  const maxAvailableEpisodes = Math.max(baseEpisodes, finalNumEpisodes);

  useEffect(() => {
    if (anime && isSafeAnime(anime)) {
      const maxEps = baseEpisodes > 0 ? baseEpisodes : (anime.episodes || undefined);
      addToHistory({
        mal_id: id,
        title: anime.title.english || anime.title.romaji || "Anime",
        image_url: anime.coverImage.large || anime.coverImage.extraLarge,
        episode,
        max_episodes: maxEps,
        status: anime.status || undefined,
        language: effectiveLanguage,
      });
    }
  }, [anime, baseEpisodes, episode, id, addToHistory, effectiveLanguage]);

  usePlayerEvents(
    id,
    episode,
    activeSource,
    provider,
    autoNext,
    handleMegaplayAniError,
    handleAniPmFailover,
    handleAniPmDubAvailability,
    updateProgress
  );
  useAutoNextEpisode(id, episode, maxAvailableEpisodes, effectiveLanguage, counts);

  if (isAnimeLoading && !anime) {
    return <RouteLoading message="Loading episode details..." />;
  }

  if (!anime && isError) {
    return <RouteLoadError message="Unable to load episode details." onRetry={() => { void refetch(); }} />;
  }

  if (!anime || !isSafeAnime(anime)) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-screen bg-void-black text-on-surface">
        <h1 className="font-headline-xl text-headline-xl">Anime not found</h1>
      </div>
    );
  }

  const titleStr = anime.title.english || anime.title.romaji;
  
  const baseId = provider === "ani" ? (anime.id || id) : (anime.idMal || id);
  const iframeSrc = buildEmbedUrl({
    source: activeSource,
    provider,
    baseId,
    episode,
    language: effectiveLanguage,
    startSeconds: initialStartSeconds,
  });

  const CHUNK_SIZE = 100;
  const numChunks = Math.ceil(finalNumEpisodes / CHUNK_SIZE);
  const startEp = activeChunk * CHUNK_SIZE + 1;
  const endEp = Math.min((activeChunk + 1) * CHUNK_SIZE, finalNumEpisodes);
  const currentEpisodes = Array.from({ length: Math.max(0, endEp - startEp + 1) }, (_, i) => startEp + i);

  return (
    <div className="flex-1 bg-void-black min-h-screen pb-20 pt-14 md:pt-18">
      {/* Navigation Bar / Return */}
      <div className="w-full bg-void-black px-margin-mobile md:px-margin-desktop py-2.5 flex items-center gap-4">
        <Link href={`/anime/${id}`} className="text-on-surface-variant hover:text-cyber-cyan transition-colors flex items-center gap-2 group">
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          <span className="font-label-caps text-xs uppercase tracking-widest"><span className="text-outline-variant mr-1">[</span>RETURN<span className="text-outline-variant ml-1">]</span></span>
        </Link>
      </div>

      {/* Content Layout */}
      <div className="w-full px-margin-mobile md:px-margin-desktop py-4 grid grid-cols-1 lg:grid-cols-12 gap-gutter">
        
        {/* Left Column: Player, Controls, Episodes, Comments */}
        <div className="lg:col-span-8 flex flex-col gap-stack-lg">
          {/* Video Player Section */}
          <section className="-mx-margin-mobile lg:mx-0 w-[calc(100%+2*var(--spacing-margin-mobile))] lg:w-full bg-black relative">
            <div ref={playerRef} className="w-full aspect-video bg-surface-container flex items-center justify-center shadow-[0_0_30px_rgba(255,0,60,0.15)] relative">
              {/* Iframe key removes episode so it doesn't unmount on auto-next, allowing fullscreen preservation */}
              <iframe
                ref={iframeRef}
                key={`${activeSource}-${provider}-${effectiveLanguage}`}
                src={iframeSrc}
                onLoad={handleIframeLoad}
                allowFullScreen
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media; screen-wake-lock"
                className="w-full h-full border-none absolute inset-0 z-10"
                title={`Watch ${titleStr} Episode ${episode}`}
              />
            </div>
          </section>

          {isFailoverActive && (
            <div className="w-full bg-surface-container border border-neon-crimson/40 px-4 py-2 flex items-center justify-between gap-3 text-xs font-label-caps">
              <span className="text-on-surface-variant">
                PRIMARY SERVER UNAVAILABLE — SWITCHED TO BACKUP
              </span>
              <button
                type="button"
                onClick={() => setFailoverState(null)}
                className="flex items-center gap-1.5 text-cyber-cyan hover:text-white transition-all active:scale-95 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                RETRY SRV 1
              </button>
            </div>
          )}

          {/* Player Controls Bar */}
          <div className="w-full bg-transparent sm:bg-surface-container-lowest border-b border-outline-variant/40 sm:border-surface-variant px-0 py-3 sm:p-4 flex flex-col 2xl:flex-row 2xl:justify-between items-start 2xl:items-center gap-3 sm:gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="font-label-caps text-cyber-cyan uppercase tracking-widest border border-cyber-cyan px-2 py-0.5 text-xs clip-corner bg-cyber-cyan/10">
                  {anime.format || "TV"}
                </span>
                <span className="font-label-caps text-on-surface-variant text-xs">
                  EPISODE {episode}
                </span>
              </div>
              <AnimeTitleLogo
                anilistId={anime.id}
                malId={anime.idMal}
                title={titleStr || "Anime"}
                format={anime.format}
                size="watch"
                fallbackClassName="block font-headline-xl text-xl sm:text-2xl text-on-surface drop-shadow-[0_0_10px_rgba(255,255,255,0.1)] line-clamp-1"
              />
            </div>

            <div className="w-full 2xl:w-auto flex flex-col gap-2 sm:flex-row sm:flex-nowrap sm:items-center sm:justify-between 2xl:justify-start sm:gap-3 sm:bg-surface-container sm:px-3.5 sm:py-2 sm:clip-chip sm:border sm:border-outline-variant/30 sm:shrink-0">
              {/* Row 1 on mobile: Server + Audio */}
              <div className="w-full sm:w-auto flex items-center justify-between sm:justify-start gap-2 sm:gap-3">
                {/* Server Switcher */}
                <div className="flex items-center gap-1.5" role="group" aria-label="Streaming server">
                  <button
                    type="button"
                    aria-pressed={activeSource === "anipm"}
                    onClick={() => selectSource("anipm")}
                    className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 font-label-caps text-xs px-2.5 sm:px-3 py-2 sm:py-1.5 transition-all active:scale-95 cursor-pointer clip-chip ${
                      activeSource === "anipm"
                        ? 'bg-neon-crimson text-void-black font-bold shadow-[0_0_10px_rgba(255,0,60,0.5)]'
                        : 'bg-surface-container sm:bg-surface-container-low text-on-surface-variant hover:bg-surface-glass hover:text-white'
                    }`}
                    title="Primary server (ani.pm)"
                  >
                    <Server className="w-3 h-3" /> SRV 1
                  </button>
                  <button
                    type="button"
                    aria-pressed={activeSource === "megaplay"}
                    onClick={() => selectSource("megaplay")}
                    className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 font-label-caps text-xs px-2.5 sm:px-3 py-2 sm:py-1.5 transition-all active:scale-95 cursor-pointer clip-chip ${
                      activeSource === "megaplay"
                        ? 'bg-neon-crimson text-void-black font-bold shadow-[0_0_10px_rgba(255,0,60,0.5)]'
                        : 'bg-surface-container sm:bg-surface-container-low text-on-surface-variant hover:bg-surface-glass hover:text-white'
                    }`}
                    title="Backup server (MegaPlay)"
                  >
                    <Server className="w-3 h-3" /> SRV 2
                  </button>
                </div>

                <div className="w-px h-6 bg-outline-variant/50 hidden sm:block"></div>

                {/* Sub / Dub Selector */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-pressed={effectiveLanguage === "sub"}
                    onClick={() => setLanguage("sub")}
                    className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 font-label-caps text-xs px-2.5 sm:px-3 py-2 sm:py-1.5 transition-all active:scale-95 cursor-pointer clip-chip ${
                      effectiveLanguage === "sub"
                        ? 'bg-neon-crimson text-void-black font-bold shadow-[0_0_10px_rgba(255,0,60,0.5)]'
                        : 'bg-surface-container sm:bg-surface-container-low text-on-surface-variant hover:bg-surface-glass hover:text-white'
                    }`}
                  >
                    <MessageSquare className="w-3 h-3" /> SUB
                  </button>
                  <button
                    type="button"
                    aria-pressed={effectiveLanguage === "dub"}
                    onClick={() => {
                      if (isDubAvailable) {
                        setLanguage("dub");
                      }
                    }}
                    disabled={!isDubAvailable}
                    className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 font-label-caps text-xs px-2.5 sm:px-3 py-2 sm:py-1.5 transition-all active:scale-95 clip-chip ${
                      effectiveLanguage === "dub"
                        ? 'bg-neon-crimson text-void-black font-bold shadow-[0_0_10px_rgba(255,0,60,0.5)]'
                        : 'bg-surface-container sm:bg-surface-container-low text-on-surface-variant hover:bg-surface-glass hover:text-white'
                    } ${!isDubAvailable ? 'opacity-30 cursor-not-allowed pointer-events-none' : 'cursor-pointer'}`}
                    title={getDubTooltip(isDubAvailable, counts?.is_dub)}
                  >
                    <Mic className="w-3 h-3" /> DUB
                  </button>
                </div>
              </div>

              <div className="w-px h-6 bg-outline-variant/50 hidden sm:block"></div>

              {/* Row 2 on mobile: Auto Next + My List */}
              <div className="w-full sm:w-auto grid grid-cols-2 sm:flex sm:items-center gap-2 sm:gap-3">
                {/* Auto Next */}
                <button
                  type="button"
                  aria-pressed={autoNext}
                  onClick={() => setAutoNext(!autoNext)}
                  className={`flex items-center justify-center gap-2 whitespace-nowrap shrink-0 font-label-caps text-xs px-3 py-2 sm:py-1.5 border transition-all active:scale-95 cursor-pointer clip-chip ${
                    autoNext
                      ? 'border-neon-crimson text-neon-crimson bg-neon-crimson/10 shadow-[0_0_10px_rgba(255,0,60,0.2)]'
                      : 'border-outline-variant text-on-surface-variant hover:text-white hover:border-white'
                  }`}
                >
                  <FastForward className="w-3.5 h-3.5 shrink-0" />
                  <span>AUTO NEXT</span>
                </button>

                <div className="w-px h-6 bg-outline-variant/50 hidden sm:block"></div>

                <WatchlistButton
                  animeId={id}
                  className="w-full sm:w-auto whitespace-nowrap shrink-0 px-3 py-2 sm:py-1.5 bg-surface-container sm:bg-transparent border border-outline-variant sm:border-none hover:bg-surface-glass text-xs clip-chip cursor-pointer"
                  showText
                  labelClassName="sm:hidden"
                />
              </div>
            </div>
          </div>

          {/* Season Selector */}
          <SeasonSelector
            seasons={seasons}
            currentAnimeId={anime.id}
            currentMalId={anime.idMal}
            currentRouteId={id}
            effectiveLanguage={effectiveLanguage}
          />

          {/* Episode Selector */}
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-outline-variant pb-4 mb-4">
              <h2 className="font-headline-xl text-xl text-on-surface uppercase tracking-widest">EPISODES <span className="text-neon-crimson font-label-caps text-xs align-top">{finalNumEpisodes}</span></h2>
              {anime.nextAiringEpisode && (
                <div className="text-xs font-label-caps text-neon-crimson border border-neon-crimson/30 bg-neon-crimson/5 px-3 py-1.5 clip-chip self-start sm:self-auto flex items-center gap-2">
                  <span className="w-1.5 h-1.5 bg-neon-crimson animate-pulse shadow-[0_0_8px_rgba(255,0,60,0.8)]"></span>
                  EP {anime.nextAiringEpisode.episode} AIRS ON {new Date(anime.nextAiringEpisode.airingAt * 1000).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).toUpperCase()}
                </div>
              )}
            </div>
            
            {/* Episode Pagination */}
            {numChunks > 1 && (
              <div className="flex flex-wrap gap-2 mb-4">
                {Array.from({ length: numChunks }).map((_, i) => {
                  const s = i * CHUNK_SIZE + 1;
                  const e = Math.min((i + 1) * CHUNK_SIZE, finalNumEpisodes);
                  return (
                    <button
                      type="button"
                      key={`chunk-${s}-${e}`}
                      onClick={() => setSelectedChunk({ id, ep: episode, chunk: i })}
                      className={`font-label-caps text-xs px-4 py-2 border clip-chip transition-all cursor-pointer ${
                        activeChunk === i 
                          ? 'bg-neon-crimson border-neon-crimson text-void-black font-bold shadow-[0_0_10px_rgba(255,0,60,0.5)]' 
                          : 'bg-surface-container border-outline-variant text-on-surface-variant hover:border-cyber-cyan hover:text-cyber-cyan hover:bg-cyber-cyan/10'
                      }`}
                    >
                      EP {s} - {e}
                    </button>
                  );
                })}
              </div>
            )}
            
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-10 gap-2 max-h-100 overflow-y-auto pr-2 custom-scrollbar">
              {currentEpisodes.length > 0 ? (
                currentEpisodes.map((epNum) => {
                  const isCurrent = epNum.toString() === episode;
                  
                  // Predictively switch to sub for next episodes if dub isn't out yet
                  const targetLang = (effectiveLanguage === "dub" && counts && (counts.is_dub === null || counts.is_dub === 0 || epNum > counts.is_dub)) ? "sub" : effectiveLanguage;
                  
                  return (
                    <Link key={epNum} href={`/watch/${id}/${epNum}?lang=${targetLang}`}>
                      <div className={`min-h-11 flex items-center justify-center p-3 font-headline-lg transition-colors clip-chip text-center cursor-pointer border ${
                        isCurrent 
                        ? 'bg-neon-crimson text-void-black border-neon-crimson shadow-[0_0_10px_rgba(255,0,60,0.5)] font-bold' 
                        : 'bg-surface-container hover:bg-neon-crimson hover:text-void-black text-on-surface border-outline-variant hover:border-neon-crimson hover:shadow-[0_0_10px_rgba(255,0,60,0.5)]'
                      }`}>
                        {epNum}
                      </div>
                    </Link>
                  );
                })
              ) : (
                <div className="col-span-full text-on-surface-variant py-8">No episodes found.</div>
              )}
            </div>
          </div>

          <CommentsSection animeId={id} episodeNumber={episode} />
        </div>

        {/* Right Column: Anime Info & Recommendations */}
        <div className="lg:col-span-4 flex flex-col gap-stack-lg">
          {/* Anime Info Context */}
          <div className="bg-transparent border-0 border-t border-outline-variant/20 pt-5 lg:pt-0 lg:bg-surface-container/50 lg:border lg:border-outline-variant/30 lg:clip-corner relative overflow-hidden group">
            {/* Faded Banner Background */}
            {(anime.bannerImage || anime.coverImage?.extraLarge) && (
              <div className="hidden lg:block absolute inset-0 z-0">
                <Image 
                  src={anime.bannerImage || anime.coverImage?.extraLarge || ""}
                  alt="Banner"
                  fill
                  unoptimized
                  sizes="(max-width: 1024px) 100vw, 33vw"
                  decoding="async"
                  className="object-cover opacity-15 md:opacity-20"
                />
                <div className="absolute inset-0 bg-linear-to-r from-void-black via-void-black/80 to-transparent" />
                <div className="absolute inset-0 bg-linear-to-t from-void-black via-transparent to-transparent" />
              </div>
            )}
            
            <div className="px-0 lg:p-5 flex flex-col gap-4 relative z-10">
              <div className="flex gap-4 items-start">
                <div className="relative w-24 h-36 shrink-0 border border-outline-variant/30 shadow-[0_0_15px_rgba(255,0,60,0.2)]">
                  <Image 
                    src={anime.coverImage?.large || anime.coverImage?.extraLarge}
                    alt={titleStr || ""}
                    fill
                    unoptimized
                    sizes="96px"
                    decoding="async"
                    className="object-cover"
                  />
                </div>
                <div className="flex flex-col flex-1 min-w-0 justify-center">
                  <h2 className="font-headline-xl text-lg text-on-surface mb-1.5 drop-shadow-[0_0_10px_rgba(255,255,255,0.1)] line-clamp-2">{titleStr}</h2>
                  <div className="flex items-center gap-2 mb-2 text-xs">
                    <span className="text-cyber-cyan font-bold font-headline-lg">{anime.averageScore ? `${(anime.averageScore / 10).toFixed(1)}/10` : "N/A"}</span>
                    <span className="text-on-surface-variant font-label-caps">&bull;</span>
                    <span className="text-on-surface-variant font-label-caps uppercase">{anime.seasonYear || 'N/A'}</span>
                    <span className="text-on-surface-variant font-label-caps">&bull;</span>
                    <span className="text-on-surface-variant font-label-caps uppercase">{anime.status?.replace('_', ' ')}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {anime.genres?.slice(0, 4).map(g => (
                      <span key={g} className="text-[11px] font-label-caps px-1.5 py-0.5 border border-outline-variant/30 text-on-surface-variant">{g}</span>
                    ))}
                  </div>
                </div>
              </div>
              <p 
                className="text-on-surface-variant/80 text-xs sm:text-sm leading-relaxed line-clamp-4"
                dangerouslySetInnerHTML={{ __html: sanitizeAnimeHtml(anime.description) || 'No description available.' }}
              />
            </div>
          </div>

          {/* More Like This Recommendations */}
          <div className="flex flex-col gap-stack-lg">
            <div className="flex items-center justify-between border-b border-outline-variant pb-4">
              <h2 className="font-headline-xl text-xl text-on-surface tracking-wider">MORE LIKE THIS</h2>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              {anime.recommendations?.slice(0, 8).map((rec) => (
                <Link key={rec.idMal || ""} href={`/anime/${rec.idMal || ""}`} className="relative aspect-3/4 bg-surface-container overflow-hidden group border border-outline-variant/30 hover:border-cyber-cyan transition-[transform,border-color] duration-200 active:scale-[0.98] block clip-corner">
                  {(rec.coverImage?.large || rec.coverImage?.extraLarge) && (
                    <Image 
                      src={rec.coverImage.large || rec.coverImage.extraLarge} 
                      alt={rec.title?.english || rec.title?.romaji || ""} 
                      fill 
                      unoptimized
                      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 15vw"
                      decoding="async"
                      className="object-cover opacity-85 group-hover:opacity-100 group-hover:scale-105 transition-[transform,opacity] duration-300 ease-out z-0"
                    />
                  )}
                  <div className="absolute inset-0 bg-linear-to-t from-void-black via-void-black/20 to-transparent z-0" />
                  <div className="absolute top-2 right-2 bg-void-black/80 text-neon-crimson font-label-caps text-xs px-2 py-1 border border-neon-crimson/50 clip-chip z-10">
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
        </div>
      </div>
    </div>
  );
}
