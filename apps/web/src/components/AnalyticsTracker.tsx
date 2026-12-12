"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { trackEvent } from "@/lib/track";

/**
 * Tracks page_view on public route changes (deduplicated for React StrictMode).
 */
export function AnalyticsTracker() {
  const pathname = usePathname();
  const lastTrackedRef = useRef<{ path: string; at: number } | null>(null);

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin")) return;
    const now = Date.now();
    const prev = lastTrackedRef.current;
    if (prev && prev.path === pathname && now - prev.at < 1500) {
      return;
    }
    lastTrackedRef.current = { path: pathname, at: now };
    trackEvent({ eventType: "page_view", path: pathname });
  }, [pathname]);

  return null;
}

export function AlbumViewTracker({
  albumId,
  slug,
  title,
}: {
  albumId: string;
  slug: string;
  title: string;
}) {
  const firedRef = useRef<string | null>(null);

  useEffect(() => {
    if (firedRef.current === albumId) return;
    firedRef.current = albumId;
    trackEvent({
      eventType: "album_view",
      path: `/albuns/${slug}`,
      albumId,
      label: title,
    });
  }, [albumId, slug, title]);

  return null;
}
