"use client";

import Link from "next/link";
import Image from "next/image";
import { WatchlistButton } from "@/components/watchlist/WatchlistButton";
import type { AniListAnime } from "@/lib/api/anilist";

interface ProfileAnimeCardProps {
  animeId: string;
  dateAdded: string;
  /** Pre-fetched anime data from parent batch query. When provided, skips the per-card AniList fetch. */
  anime?: AniListAnime;
}

export function ProfileAnimeCard({ animeId, dateAdded, anime: prefetchedAnime }: ProfileAnimeCardProps) {
  const anime = prefetchedAnime;
  if (!anime) {
    return (
      <Link
        href={`/anime/${animeId}`}
        className="aspect-3/4 bg-surface-container/50 clip-corner border border-outline-variant/30 flex flex-col justify-end p-4"
      >
        <span className="font-label-caps text-xs text-on-surface-variant">Anime details unavailable</span>
        <span className="font-label-caps text-xs text-on-surface-variant mt-1">
          Added: {new Date(dateAdded).toLocaleDateString()}
        </span>
      </Link>
    );
  }

  return (
    <div className="relative aspect-3/4 bg-surface-container overflow-hidden group border border-outline-variant/30 hover:border-cyber-cyan transition-[transform,border-color] duration-200 hover:-translate-y-0.5 active:scale-[0.98] block clip-corner">
      <Link href={`/anime/${animeId}`} className="absolute inset-0 z-0">
        {(anime.coverImage?.large || anime.coverImage?.extraLarge) && (
          <Image 
            src={anime.coverImage.large || anime.coverImage.extraLarge} 
            alt={anime.title?.english || anime.title?.romaji || "Anime"} 
            fill 
            unoptimized
            sizes="(max-width: 768px) 50vw, 33vw"
            decoding="async"
            className="object-cover opacity-85 group-hover:opacity-100 group-hover:scale-105 transition-[transform,opacity] duration-300 ease-out z-0"
          />
        )}
        <div className="absolute inset-0 bg-linear-to-t from-void-black via-void-black/40 to-transparent z-0" />
      </Link>
      
      <div className="absolute top-2 right-2 z-10 flex flex-col items-end gap-2">
        <div className="bg-void-black/90 text-neon-crimson font-label-caps text-xs px-2 py-1 border border-neon-crimson/50 clip-chip">
          {anime.averageScore ? (anime.averageScore / 10).toFixed(1) : "N/A"}
        </div>
        <WatchlistButton animeId={animeId} initialInList={true} showText={false} className="w-8 h-8 p-0" />
      </div>

      <Link href={`/anime/${animeId}`} className="absolute bottom-0 left-0 w-full p-4 z-10">
        <h3 className="font-headline-lg text-[16px] text-white leading-tight line-clamp-2 group-hover:text-cyber-cyan transition-colors">
          {anime.title?.english || anime.title?.romaji}
        </h3>
        <span className="font-label-caps text-xs text-on-surface-variant mt-1 block">
          Added: {new Date(dateAdded).toLocaleDateString()}
        </span>
      </Link>
    </div>
  );
}
