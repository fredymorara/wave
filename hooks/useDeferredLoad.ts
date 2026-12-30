import { useEffect, useRef, useState } from "react";

export function useDeferredLoad(timeoutMs = 1000) {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let idleCallbackId: number | undefined;

    const release = () => setIsReady(true);

    if (typeof window.requestIdleCallback === "function") {
      idleCallbackId = window.requestIdleCallback(release, { timeout: timeoutMs });
    } else {
      timeoutId = globalThis.setTimeout(release, timeoutMs);
    }

    return () => {
      if (idleCallbackId !== undefined) {
        window.cancelIdleCallback(idleCallbackId);
      }
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [timeoutMs]);

  return isReady;
}

export function useInViewOnce<T extends HTMLElement = HTMLElement>(
  rootMargin = "350px 0px",
  fallbackMs?: number
) {
  const ref = useRef<T | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (isVisible) return;

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let idleCallbackId: number | undefined;
    let observer: IntersectionObserver | undefined;

    const reveal = () => {
      setIsVisible(true);
      observer?.disconnect();
    };

    const el = ref.current;
    if (el && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            reveal();
          }
        },
        { rootMargin }
      );
      observer.observe(el);
    } else if (fallbackMs === undefined) {
      timeoutId = globalThis.setTimeout(reveal, 0);
    }

    if (fallbackMs !== undefined) {
      if (typeof window.requestIdleCallback === "function") {
        idleCallbackId = window.requestIdleCallback(reveal, { timeout: fallbackMs });
      } else {
        timeoutId = globalThis.setTimeout(reveal, fallbackMs);
      }
    }

    return () => {
      observer?.disconnect();
      if (idleCallbackId !== undefined) {
        window.cancelIdleCallback(idleCallbackId);
      }
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [isVisible, rootMargin, fallbackMs]);

  return { ref, isVisible };
}
