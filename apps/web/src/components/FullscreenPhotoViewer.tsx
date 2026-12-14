"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Download,
  Link2,
  Maximize2,
  Minimize2,
} from "lucide-react";
import type { PublicPhoto } from "@/lib/photos";
import { trackEvent } from "@/lib/track";
import { triggerPhotoDownload } from "@/components/PhotoDownloadButtons";

interface FullscreenPhotoViewerProps {
  photo: PublicPhoto;
  /** When true, rendered at /foto/[slug]/tela-cheia as a standalone page */
  standalone?: boolean;
  /** When used as an overlay inside /foto/[slug], closes the overlay */
  onClose?: () => void;
}

export function FullscreenPhotoViewer({
  photo,
  standalone = false,
  onClose,
}: FullscreenPhotoViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hudVisible, setHudVisible] = useState(true);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const trackedFsRef = useRef<string | null>(null);

  useEffect(() => {
    if (trackedFsRef.current === photo.id) return;
    trackedFsRef.current = photo.id;
    trackEvent({
      eventType: "photo_fullscreen",
      path: standalone
        ? `/foto/${photo.slug}/tela-cheia`
        : `/foto/${photo.slug}`,
      photoId: photo.id,
      label: photo.title,
    });
  }, [photo.id, photo.slug, photo.title, standalone]);

  const highResSrc =
    photo.urls.avif2400 ??
    photo.urls.webp2400 ??
    photo.urls.avif1280 ??
    photo.urls.webp1280 ??
    photo.urls.webp960 ??
    photo.urls.webp640;

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [highResSrc]);

  const showHudTemporarily = useCallback(() => {
    setHudVisible(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      setHudVisible(false);
    }, 2800);
  }, []);

  useEffect(() => {
    showHudTemporarily();
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [showHudTemporarily]);

  useEffect(() => {
    const onFsChange = () => {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleNativeFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await (containerRef.current ?? document.documentElement).requestFullscreen();
      }
    } catch {
      // Safari iOS doesn't expose requestFullscreen on non-video elements
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (document.fullscreenElement) {
          void document.exitFullscreen();
        } else if (onClose) {
          onClose();
        }
      } else if (e.key === "f" || e.key === "F") {
        void toggleNativeFullscreen();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, toggleNativeFullscreen]);

  // Lock background scroll when mounted as an overlay
  useEffect(() => {
    if (standalone) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [standalone]);

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/foto/${photo.slug}/tela-cheia`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const exifSummary = [
    photo.exif?.camera,
    photo.exif?.focalLengthMm ? `${photo.exif.focalLengthMm}mm` : null,
    photo.exif?.aperture,
    photo.exif?.shutterSpeed,
    photo.exif?.iso ? `ISO ${photo.exif.iso}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      ref={containerRef}
      onMouseMove={showHudTemporarily}
      onClick={() => setHudVisible((v) => !v)}
      className="fixed inset-0 z-50 flex h-dvh w-screen select-none items-center justify-center bg-[#050506]"
    >
      {/* Blurred instant ThumbHash backdrop */}
      {photo.placeholderDataUrl && !loaded && (
        <img
          src={photo.placeholderDataUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-contain opacity-80 blur-sm"
        />
      )}

      {/* High-resolution full-bleed photograph */}
      {highResSrc && (
        <img
          ref={imgRef}
          src={highResSrc}
          alt={photo.title}
          width={photo.width}
          height={photo.height}
          fetchPriority="high"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(true)}
          className={`max-h-dvh max-w-screen object-contain transition-opacity duration-300 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
      )}

      {/* Top auto-hiding HUD */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`fixed top-0 right-0 left-0 z-10 flex items-center justify-between gap-3 bg-gradient-to-b from-black/80 via-black/40 to-transparent px-4 py-4 transition-opacity duration-300 sm:px-6 ${
          hudVisible ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}
      >
        {standalone ? (
          <Link
            href={`/foto/${photo.slug}`}
            className="flex items-center gap-2 rounded-full border border-white/15 bg-black/60 px-3.5 py-2 text-xs text-zinc-200 backdrop-blur-md transition hover:border-[var(--color-accent-primary)] hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Detalhes da foto</span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="flex cursor-pointer items-center gap-2 rounded-full border border-white/15 bg-black/60 px-3.5 py-2 text-xs text-zinc-200 backdrop-blur-md transition hover:border-[var(--color-accent-primary)] hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Voltar</span>
          </button>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-3 py-2 font-mono text-xs text-zinc-200 backdrop-blur-md transition hover:border-[var(--color-accent-primary)] hover:text-white"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>Link copiado</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Copiar link</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void toggleNativeFullscreen()}
            aria-label="Alternar tela cheia do navegador"
            className="hidden cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-black/60 p-2 text-zinc-200 backdrop-blur-md transition hover:border-[var(--color-accent-primary)] hover:text-white sm:flex"
          >
            {isNativeFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void triggerPhotoDownload(photo.id, "original")}
            aria-label="Baixar original em alta resolução"
            className="flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--color-accent-primary)] px-3.5 py-2 text-xs font-semibold text-black transition hover:opacity-90"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Baixar</span>
          </button>
        </div>
      </div>

      {/* Bottom subtle editorial caption */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`fixed right-0 bottom-0 left-0 z-10 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-5 py-5 transition-opacity duration-300 sm:px-8 ${
          hudVisible ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto flex max-w-5xl flex-col justify-between gap-1 sm:flex-row sm:items-end">
          <p className="font-serif text-2xl text-white sm:text-3xl">
            {photo.title}
          </p>
          {exifSummary && (
            <p className="font-mono text-[11px] text-zinc-300">{exifSummary}</p>
          )}
        </div>
      </div>
    </div>
  );
}
