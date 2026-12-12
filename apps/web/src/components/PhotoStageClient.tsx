"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Link2, Maximize2 } from "lucide-react";
import type { PublicPhoto } from "@/lib/photos";
import { trackEvent } from "@/lib/track";
import { FullscreenPhotoViewer } from "./FullscreenPhotoViewer";
import { PhotoImage } from "./PhotoImage";

interface PhotoStageClientProps {
  photo: PublicPhoto;
}

export function PhotoStageClient({ photo }: PhotoStageClientProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const trackedPhotoRef = useRef<string | null>(null);

  useEffect(() => {
    if (trackedPhotoRef.current === photo.id) return;
    trackedPhotoRef.current = photo.id;
    trackEvent({
      eventType: "photo_view",
      path: `/foto/${photo.slug}`,
      photoId: photo.id,
      label: photo.title,
    });
  }, [photo.id, photo.slug, photo.title]);

  const handleCopyFullscreenLink = async () => {
    const url = `${window.location.origin}/foto/${photo.slug}/tela-cheia`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <>
      <div className="space-y-3">
        <div
          role="button"
          tabIndex={0}
          onClick={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setOpen(true);
            }
          }}
          aria-label="Abrir fotografia em tela cheia"
          className="group relative cursor-zoom-in overflow-hidden rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] transition hover:border-[var(--color-accent-primary)]"
        >
          <div
            className="w-full"
            style={{
              aspectRatio:
                photo.width > 0 && photo.height > 0
                  ? `${photo.width} / ${photo.height}`
                  : "3 / 2",
              maxHeight: "74vh",
            }}
          >
            <PhotoImage
              photo={photo}
              sizes="(max-width: 1024px) 100vw, 65vw"
              priority
              objectFit="contain"
            />
          </div>

          <div className="absolute right-3 bottom-3 flex items-center gap-1.5 rounded-full border border-white/15 bg-black/75 px-3 py-1.5 font-mono text-[11px] text-white backdrop-blur-sm transition group-hover:border-[var(--color-accent-primary)] md:right-4 md:bottom-4">
            <Maximize2 className="h-3.5 w-3.5 text-[var(--color-accent-primary)]" />
            <span>Tela cheia</span>
          </div>

          <div className="absolute bottom-3 left-3 rounded-full border border-[var(--color-border-subtle)] bg-black/75 px-3 py-1.5 font-mono text-[11px] text-zinc-300 backdrop-blur-sm md:bottom-4 md:left-4 md:px-4 md:py-2 md:text-xs">
            {photo.width} × {photo.height} px ·{" "}
            {photo.exif?.colorSpace ?? "sRGB"}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3.5 py-2 text-xs text-[var(--color-text-primary)] transition hover:border-[var(--color-accent-primary)]"
          >
            <Maximize2 className="h-3.5 w-3.5 text-[var(--color-accent-primary)]" />
            <span>Ver em tela cheia</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyFullscreenLink()}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3.5 py-2 font-mono text-xs text-[var(--color-text-secondary)] transition hover:border-[var(--color-accent-primary)] hover:text-[var(--color-text-primary)]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Link copiado</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Copiar link em tela cheia</span>
                </>
              )}
            </button>

            <Link
              href={`/foto/${photo.slug}/tela-cheia`}
              className="hidden rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-2 font-mono text-xs text-[var(--color-text-muted)] transition hover:border-[var(--color-accent-primary)] hover:text-[var(--color-text-primary)] sm:inline-block"
            >
              Abrir link direto ↗
            </Link>
          </div>
        </div>
      </div>

      {open && (
        <FullscreenPhotoViewer photo={photo} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
