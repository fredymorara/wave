/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";
import { useAnimeArtwork } from "@/hooks/useAnimeArtwork";
import { getTmdbSrcSet } from "@/lib/utils/imageVariants";

interface AnimeTitleLogoProps {
  readonly anilistId?: number | null;
  readonly malId?: number | null;
  readonly title: string;
  readonly format?: string | null;
  readonly initialLogoUrl?: string | null;
  readonly size?: "hero" | "details" | "watch";
  readonly fallbackClassName: string;
  readonly wrapperClassName?: string;
  readonly style?: React.CSSProperties;
}

const SIZE_CLASSES: Record<"hero" | "details" | "watch", string> = {
  hero: "max-h-[clamp(6.5rem,18vw,13rem)] max-w-[min(85vw,620px)]",
  details: "max-h-16 sm:max-h-24 md:max-h-36 lg:max-h-44 max-w-[min(65vw,220px)] sm:max-w-[360px] md:max-w-[480px]",
  watch: "max-h-12 sm:max-h-16 md:max-h-20 max-w-[200px] sm:max-w-[320px] md:max-w-[400px]",
};

const RESERVE_CLASSES: Record<"hero" | "details" | "watch", string> = {
  hero: "min-h-[clamp(6.5rem,18vw,13rem)]",
  details: "min-h-14 sm:min-h-20 md:min-h-28",
  watch: "min-h-10 sm:min-h-14",
};

const LOGO_SIZES: Record<"hero" | "details" | "watch", string> = {
  hero: "(max-width: 640px) 85vw, 620px",
  details: "(max-width: 640px) 220px, (max-width: 768px) 360px, 480px",
  watch: "(max-width: 640px) 200px, (max-width: 768px) 320px, 400px",
};

export function AnimeTitleLogo({
  anilistId,
  malId,
  title,
  format,
  initialLogoUrl,
  size = "details",
  fallbackClassName,
  wrapperClassName,
  style,
}: AnimeTitleLogoProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const hasInitialLogo = initialLogoUrl !== undefined;

  const { logoUrl: queriedLogoUrl, isPending } = useAnimeArtwork({
    anilistId,
    malId,
    title,
    format,
    enabled: !hasInitialLogo,
  });

  const logoUrl = hasInitialLogo ? initialLogoUrl : queriedLogoUrl;
  const isResolving = !hasInitialLogo && isPending;
  const hasUsableLogo = Boolean(logoUrl && failedUrl !== logoUrl);
  const showFallbackText = !isResolving && !hasUsableLogo;

  return (
    <h1
      className={`${wrapperClassName ? `${wrapperClassName} ` : ""}${!showFallbackText ? `${RESERVE_CLASSES[size]} flex items-end justify-start text-left w-full` : "text-left"}`}
      style={style}
    >
      {hasUsableLogo && logoUrl ? (
        <>
          <img
            src={logoUrl}
            srcSet={getTmdbSrcSet(logoUrl, "logo")}
            sizes={LOGO_SIZES[size]}
            alt={title}
            decoding="async"
            onError={() => setFailedUrl(logoUrl)}
            className={`block h-auto w-auto object-contain object-left drop-shadow-[0_4px_20px_rgba(0,0,0,0.85)] ${SIZE_CLASSES[size]}`}
          />
          <span className="sr-only">{title}</span>
        </>
      ) : isResolving ? (
        <span className="sr-only">{title}</span>
      ) : (
        <span className={fallbackClassName}>{title}</span>
      )}
    </h1>
  );
}
