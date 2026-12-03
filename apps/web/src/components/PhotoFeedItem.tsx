"use client";

import { useEffect, useRef } from "react";

interface PhotoFeedItemProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Mobile-specific (<768px) continuous scroll-linked feed animation:
 * Photos smoothly rise and fade in as they enter from the bottom, stay crisp at 100%
 * in the center reading zone, and softly fade/recede as they exit the top/bottom edges.
 * Runs via direct DOM style updates inside rAF (zero React re-renders -> 60/120fps).
 */
export function PhotoFeedItem({
  children,
  className = "",
}: PhotoFeedItemProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const mobileMq = window.matchMedia("(max-width: 767px)");
    const reducedMotionMq = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    const resetStyles = () => {
      el.style.opacity = "";
      el.style.transform = "";
      el.style.willChange = "";
    };

    if (!mobileMq.matches || reducedMotionMq.matches) {
      resetStyles();
      return;
    }

    let rafId: number | null = null;
    let isNearby = true;

    const updateFrame = () => {
      rafId = null;
      if (!mobileMq.matches || reducedMotionMq.matches) {
        resetStyles();
        return;
      }

      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;

      // Normalized vertical position of card center relative to viewport height
      // 0 = top edge, 0.5 = center, 1 = bottom edge
      const cardCenter = rect.top + rect.height * 0.5;
      const visibleTop = Math.max(0, rect.top);
      const visibleBottom = Math.min(vh, rect.bottom);
      const visibleHeight = Math.max(0, visibleBottom - visibleTop);
      const visibleRatio =
        rect.height > 0 ? Math.min(1, visibleHeight / Math.min(rect.height, vh * 0.72)) : 1;

      // Soft focus envelope: full clarity when >= 55% of the photo is in view,
      // smooth cubic fade + subtle vertical drift & scale as it enters or exits.
      const enterExit = Math.min(1, visibleRatio / 0.55);
      const eased = enterExit * enterExit * (3 - 2 * enterExit); // smoothstep

      const opacity = 0.14 + 0.86 * eased;
      const scale = 0.955 + 0.045 * eased;

      // Direction-aware vertical drift: entering from bottom slides up (+22 -> 0),
      // leaving through top drifts softly up (0 -> -14)
      const isBelowCenter = cardCenter > vh * 0.5;
      const translateY = isBelowCenter
        ? (1 - eased) * 24
        : -(1 - eased) * 14;

      el.style.willChange = "transform, opacity";
      el.style.opacity = opacity.toFixed(3);
      el.style.transform = `translate3d(0, ${translateY.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
    };

    const scheduleUpdate = () => {
      if (!isNearby || rafId !== null) return;
      rafId = window.requestAnimationFrame(updateFrame);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        isNearby = Boolean(entry?.isIntersecting);
        if (isNearby) {
          scheduleUpdate();
        } else {
          // Keep offscreen items gently faded so entering is always smooth
          const rect = el.getBoundingClientRect();
          const vh = window.innerHeight || 800;
          const below = rect.top >= vh * 0.5;
          el.style.opacity = "0.14";
          el.style.transform = `translate3d(0, ${below ? 24 : -14}px, 0) scale(0.955)`;
        }
      },
      { rootMargin: "120px 0px 120px 0px", threshold: 0 }
    );

    observer.observe(el);
    updateFrame();

    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });

    const onMediaChange = () => {
      if (!mobileMq.matches || reducedMotionMq.matches) {
        resetStyles();
      } else {
        updateFrame();
      }
    };
    mobileMq.addEventListener("change", onMediaChange);
    reducedMotionMq.addEventListener("change", onMediaChange);

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      mobileMq.removeEventListener("change", onMediaChange);
      reducedMotionMq.removeEventListener("change", onMediaChange);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      resetStyles();
    };
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
