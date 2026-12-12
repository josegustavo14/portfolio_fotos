"use client";

export type ClientAnalyticsEventType =
  | "page_view"
  | "photo_view"
  | "photo_fullscreen"
  | "album_view"
  | "album_slideshow"
  | "search"
  | "filter";

export interface ClientTrackInput {
  eventType: ClientAnalyticsEventType;
  path?: string;
  photoId?: string;
  albumId?: string;
  label?: string;
}

/**
 * Lightweight, non-blocking client beacon to POST /api/track.
 * Automatically skips /admin routes and captures referrer + utm_source.
 */
export function trackEvent(input: ClientTrackInput): void {
  if (typeof window === "undefined") return;
  const path = input.path ?? window.location.pathname;
  if (path.startsWith("/admin")) return;

  try {
    const params = new URLSearchParams(window.location.search);
    const utmSource =
      params.get("utm_source") ?? params.get("ref") ?? undefined;
    const body = JSON.stringify({
      eventType: input.eventType,
      path,
      photoId: input.photoId,
      albumId: input.albumId,
      label: input.label,
      referrer: document.referrer || undefined,
      utmSource,
    });

    if (typeof navigator !== "undefined" && navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon("/api/track", blob);
    } else {
      void fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      });
    }
  } catch {
    // Analytics must never interrupt UX
  }
}
