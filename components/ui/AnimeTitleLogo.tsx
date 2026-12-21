/* eslint-disable @next/next/no-img-element */
"use client";

import { useState } from "react";
import { useAnimeArtwork } from "@/hooks/useAnimeArtwork";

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
  hero: "max-h-32 sm:max-h-40 md:max-h-48 lg:max-h-56 max-w-[320px] sm:max-w-[440px] md:max-w-[560px] lg:max-w-[640px]",
  details: "max-h-24 sm:max-h-32 md:max-h-40 lg:max-h-44 max-w-[280px] sm:max-w-[400px] md:max-w-[500px]",
  watch: "max-h-14 sm:max-h-16 md:max-h-20 max-w-[240px] sm:max-w-[340px] md:max-w-[400px]",
};

const RESERVE_CLASSES: Record<"hero" | "details" | "watch", string> = {
  hero: "min-h-24 sm:min-h-32 md:min-h-40",
  details: "min-h-20 sm:min-h-28 md:min-h-32",
  watch: "min-h-10 sm:min-h-14",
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
      className={`${wrapperClassName ? `${wrapperClassName} ` : ""}${!showFallbackText ? `${RESERVE_CLASSES[size]} flex items-end` : ""}`}
      style={style}
    >
      {hasUsableLogo && logoUrl ? (
        <>
          <img
            src={logoUrl}
            alt={title}
            decoding="async"
            onError={() => setFailedUrl(logoUrl)}
            className={`block w-auto object-contain object-left drop-shadow-[0_4px_20px_rgba(0,0,0,0.85)] ${SIZE_CLASSES[size]}`}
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
