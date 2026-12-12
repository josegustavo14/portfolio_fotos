"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Link2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Shuffle,
} from "lucide-react";
import type { PublicAlbum, PublicPhoto } from "@/lib/photos";
import { trackEvent } from "@/lib/track";

interface AlbumSlideshowViewerProps {
  album: PublicAlbum;
  photos: PublicPhoto[];
  initialIntervalSec: number;
}

function shufflePhotos(list: PublicPhoto[], avoidFirstId?: string): PublicPhoto[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  if (avoidFirstId && copy.length > 1 && copy[0]?.id === avoidFirstId) {
    const swapIdx = 1 + Math.floor(Math.random() * (copy.length - 1));
    const tmp = copy[0]!;
    copy[0] = copy[swapIdx]!;
    copy[swapIdx] = tmp;
  }
  return copy;
}

function getBestSrc(photo: PublicPhoto): string | null {
  return (
    photo.urls.avif2400 ??
    photo.urls.webp2400 ??
    photo.urls.avif1280 ??
    photo.urls.webp1280 ??
    photo.urls.webp960 ??
    photo.urls.webp640
  );
}

export function AlbumSlideshowViewer({
  album,
  photos,
  initialIntervalSec,
}: AlbumSlideshowViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const [deck, setDeck] = useState<PublicPhoto[]>(() =>
    photos.length > 1 ? shufflePhotos(photos) : photos
  );
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [intervalSec, setIntervalSec] = useState(initialIntervalSec);
  const [hudVisible, setHudVisible] = useState(true);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const trackedSlideshowRef = useRef<string | null>(null);

  useEffect(() => {
    if (trackedSlideshowRef.current === album.id) return;
    trackedSlideshowRef.current = album.id;
    trackEvent({
      eventType: "album_slideshow",
      path: `/albuns/${album.slug}/tela-cheia`,
      albumId: album.id,
      label: album.title,
    });
  }, [album.id, album.slug, album.title]);
  const [progress, setProgress] = useState(0);

  const currentPhoto = deck[index];
  const nextPhoto = deck[(index + 1) % Math.max(1, deck.length)];

  const showHudTemporarily = useCallback(() => {
    setHudVisible(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      setHudVisible(false);
    }, 3000);
  }, []);

  useEffect(() => {
    showHudTemporarily();
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [showHudTemporarily]);

  // Preload the next random photo in the deck so crossfades are instant
  useEffect(() => {
    if (!nextPhoto) return;
    const src = getBestSrc(nextPhoto);
    if (!src) return;
    const img = new window.Image();
    img.decoding = "async";
    img.src = src;
  }, [nextPhoto]);

  const goNext = useCallback(() => {
    if (deck.length <= 1) return;
    setProgress(0);
    if (index + 1 >= deck.length) {
      const lastId = deck[index]?.id;
      setDeck(shufflePhotos(photos, lastId));
      setIndex(0);
    } else {
      setIndex((i) => i + 1);
    }
  }, [deck, index, photos]);

  const goPrev = useCallback(() => {
    if (deck.length <= 1) return;
    setProgress(0);
    setIndex((i) => (i - 1 + deck.length) % deck.length);
  }, [deck.length]);

  // Smooth timer + progress bar driving auto-advance every `intervalSec`
  useEffect(() => {
    if (!playing || deck.length <= 1) return;
    const durationMs = Math.max(2, intervalSec) * 1000;
    const startedAt = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startedAt;
      const pct = Math.min(1, elapsed / durationMs);
      setProgress(pct);
      if (elapsed >= durationMs) {
        goNext();
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing, intervalSec, index, deck, goNext]);

  const toggleNativeFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await (containerRef.current ?? document.documentElement).requestFullscreen();
      }
    } catch {
      // Unsupported on iOS Safari
    }
  }, []);

  useEffect(() => {
    const onFsChange = () =>
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        goNext();
      } else if (e.key === "ArrowLeft") {
        goPrev();
      } else if (e.key === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
        showHudTemporarily();
      } else if (e.key === "f" || e.key === "F") {
        void toggleNativeFullscreen();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNext, goPrev, showHudTemporarily, toggleNativeFullscreen]);

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/albuns/${album.slug}/tela-cheia`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  if (!currentPhoto) {
    return (
      <div className="flex h-dvh w-screen flex-col items-center justify-center gap-4 bg-[#050506] px-6 text-center text-white">
        <p className="font-serif text-3xl">{album.title}</p>
        <p className="text-sm text-zinc-400">
          Este álbum ainda não possui fotografias publicadas.
        </p>
        <Link
          href={`/albuns/${album.slug}`}
          className="rounded-full border border-white/20 px-4 py-2 text-xs text-zinc-200 hover:border-[var(--color-accent-primary)]"
        >
          ← Voltar ao álbum
        </Link>
      </div>
    );
  }

  const exifSummary = [
    currentPhoto.exif?.camera,
    currentPhoto.exif?.focalLengthMm
      ? `${currentPhoto.exif.focalLengthMm}mm`
      : null,
    currentPhoto.exif?.aperture,
    currentPhoto.exif?.shutterSpeed,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      ref={containerRef}
      onMouseMove={showHudTemporarily}
      onClick={() => setHudVisible((v) => !v)}
      onTouchStart={(e) => {
        touchStartXRef.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        const startX = touchStartXRef.current;
        const endX = e.changedTouches[0]?.clientX ?? null;
        if (startX !== null && endX !== null) {
          const delta = endX - startX;
          if (Math.abs(delta) > 48) {
            if (delta < 0) goNext();
            else goPrev();
          }
        }
        touchStartXRef.current = null;
      }}
      className="fixed inset-0 z-50 flex h-dvh w-screen select-none items-center justify-center overflow-hidden bg-[#050506]"
    >
      {/* Crossfade photo stage */}
      {deck.map((photo, idx) => {
        const active = idx === index;
        // Render only current + adjacent photos to keep memory light on mobile
        const isAdjacent =
          idx === (index + 1) % deck.length ||
          idx === (index - 1 + deck.length) % deck.length;
        if (!active && !isAdjacent) return null;

        const src = getBestSrc(photo);
        if (!src) return null;

        return (
          <img
            key={photo.id}
            src={src}
            alt={photo.title}
            decoding="async"
            fetchPriority={active ? "high" : "low"}
            className={`pointer-events-none absolute max-h-dvh max-w-screen object-contain transition-opacity duration-700 ease-in-out ${
              active ? "opacity-100" : "opacity-0"
            }`}
          />
        );
      })}

      {/* Top HUD */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`fixed top-0 right-0 left-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-black/80 via-black/40 to-transparent px-4 py-4 transition-opacity duration-300 sm:px-6 ${
          hudVisible ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}
      >
        <div className="flex items-center gap-2.5">
          <Link
            href={`/albuns/${album.slug}`}
            className="flex items-center gap-2 rounded-full border border-white/15 bg-black/60 px-3.5 py-2 text-xs text-zinc-200 backdrop-blur-md transition hover:border-[var(--color-accent-primary)] hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="max-w-[140px] truncate sm:max-w-xs">
              {album.title}
            </span>
          </Link>

          <span className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-black/50 px-3 py-2 font-mono text-[11px] text-zinc-300 backdrop-blur-md sm:inline-flex">
            <Shuffle className="h-3 w-3 text-[var(--color-accent-primary)]" />
            <span>
              {index + 1} / {deck.length}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={intervalSec}
            onChange={(e) => setIntervalSec(Number(e.target.value))}
            aria-label="Tempo entre fotos"
            className="rounded-full border border-white/15 bg-black/70 px-3 py-2 font-mono text-xs text-zinc-200 backdrop-blur-md focus:border-[var(--color-accent-primary)] focus:outline-none"
          >
            {[3, 5, 8, 10, 15, 30].map((sec) => (
              <option key={sec} value={sec}>
                {sec}s
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-3 py-2 font-mono text-xs text-zinc-200 backdrop-blur-md transition hover:border-[var(--color-accent-primary)] hover:text-white"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>Copiado</span>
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
            aria-label="Tela cheia do navegador"
            className="hidden cursor-pointer rounded-full border border-white/15 bg-black/60 p-2 text-zinc-200 backdrop-blur-md transition hover:border-[var(--color-accent-primary)] hover:text-white sm:flex"
          >
            {isNativeFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Bottom HUD: Title + Playback Controls */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`fixed right-0 bottom-0 left-0 z-10 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-5 pt-10 pb-6 transition-opacity duration-300 sm:px-8 ${
          hudVisible ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 sm:flex-row sm:items-end">
          <div className="text-center sm:text-left">
            <Link
              href={`/foto/${currentPhoto.slug}`}
              className="font-serif text-2xl text-white hover:text-[var(--color-accent-primary)] sm:text-3xl"
            >
              {currentPhoto.title}
            </Link>
            {exifSummary && (
              <p className="mt-0.5 font-mono text-[11px] text-zinc-300">
                {exifSummary}
              </p>
            )}
          </div>

          {deck.length > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Foto anterior"
                className="cursor-pointer rounded-full border border-white/15 bg-black/60 p-2.5 text-zinc-200 backdrop-blur-md transition active:scale-95 hover:border-[var(--color-accent-primary)]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? "Pausar apresentação" : "Continuar apresentação"}
                className="flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--color-accent-primary)] px-4 py-2.5 text-xs font-semibold text-black transition active:scale-95 hover:opacity-90"
              >
                {playing ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>Pausar</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>Reproduzir</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={goNext}
                aria-label="Próxima foto"
                className="cursor-pointer rounded-full border border-white/15 bg-black/60 p-2.5 text-zinc-200 backdrop-blur-md transition active:scale-95 hover:border-[var(--color-accent-primary)]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Hairline slideshow countdown progress bar */}
      {deck.length > 1 && (
        <div className="fixed right-0 bottom-0 left-0 z-20 h-[2px] bg-white/10">
          <div
            className="h-full bg-[var(--color-accent-primary)]"
            style={{ width: `${(progress * 100).toFixed(2)}%` }}
          />
        </div>
      )}
    </div>
  );
}
