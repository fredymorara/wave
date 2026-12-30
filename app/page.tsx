import { unstable_cache } from "next/cache";
import { anilistApi, dedupeHeroAnime, type AniListAnime } from "@/lib/api/anilist";
import { resolveAnimeArtwork } from "@/lib/api/logo";
import HomeClient from "./HomeClient";

const getCachedHeroAnime = unstable_cache(
  async (): Promise<AniListAnime[]> => {
    try {
      const rawHeroList = await anilistApi.getTrending(15, 1);
      const heroList = dedupeHeroAnime(rawHeroList).slice(0, 10);
      const enriched = await Promise.allSettled(
        heroList.map(async (anime) => {
          const { logoUrl, backdropUrl } = await resolveAnimeArtwork({
            anilistId: anime.id,
            malId: anime.idMal,
            title: anime.title.english || anime.title.romaji,
            format: anime.format,
          });
          return { ...anime, logoUrl, backdropUrl };
        })
      );
      return enriched.map((res, index) =>
        res.status === "fulfilled" ? res.value : heroList[index]
      );
    } catch (error) {
      console.warn("[Home hero] Failed to load server-side hero data:", error);
      return [];
    }
  },
  ["home-hero-anime-v5"],
  { revalidate: 60 * 60 }
);

export default async function Page() {
  const heroAnime = await getCachedHeroAnime();
  return <HomeClient initialHeroAnime={heroAnime} />;
}
