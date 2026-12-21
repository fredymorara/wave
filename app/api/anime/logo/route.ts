import { NextResponse } from "next/server";
import { resolveAnimeArtwork } from "@/lib/api/logo";

function parsePositiveId(value: string | null): number | null {
  if (!value) return null;
  const num = Number.parseInt(value, 10);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const anilistId = parsePositiveId(searchParams.get("anilistId"));
  const malId = parsePositiveId(searchParams.get("malId"));
  const title = searchParams.get("title")?.trim() || null;
  const format = searchParams.get("format")?.trim() || null;

  if (!anilistId && !malId && !title) {
    return NextResponse.json({ logoUrl: null, backdropUrl: null }, { status: 200 });
  }

  try {
    const artwork = await resolveAnimeArtwork({
      anilistId,
      malId,
      title,
      format,
    });
    const hasAny = Boolean(artwork.logoUrl || artwork.backdropUrl);

    return NextResponse.json(artwork, {
      headers: {
        "Cache-Control": hasAny
          ? "public, s-maxage=86400, stale-while-revalidate=604800"
          : "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch {
    return NextResponse.json(
      { logoUrl: null, backdropUrl: null },
      {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      }
    );
  }
}
