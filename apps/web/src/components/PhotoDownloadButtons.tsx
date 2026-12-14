"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import type { DownloadVariant } from "@portfolio/shared";

export async function triggerPhotoDownload(
  photoId: string,
  variant: DownloadVariant
): Promise<void> {
  const res = await fetch(`/api/photos/${encodeURIComponent(photoId)}/download`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ variant }),
  });

  if (!res.ok) {
    throw new Error("Não foi possível iniciar o download.");
  }

  const data = (await res.json()) as { url?: string; filename?: string };
  if (!data.url) {
    throw new Error("Link de download indisponível.");
  }

  // Trigger browser download directly from the presigned R2 attachment URL
  const a = document.createElement("a");
  a.href = data.url;
  a.download = data.filename ?? `foto-${variant}.jpg`;
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function PhotoDownloadButtons({
  photoId,
  width,
  height,
  sizeLabel,
}: {
  photoId: string;
  width: number;
  height: number;
  sizeLabel: string;
}) {
  const [busyVariant, setBusyVariant] = useState<DownloadVariant | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleClick = async (variant: DownloadVariant) => {
    if (busyVariant) return;
    setError(null);
    setBusyVariant(variant);
    try {
      await triggerPhotoDownload(photoId, variant);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao baixar fotografia."
      );
    } finally {
      setBusyVariant(null);
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] p-4">
      <p className="text-[11px] font-semibold tracking-[0.08em] text-[var(--color-accent-primary)] uppercase">
        Download em Alta Qualidade
      </p>
      <button
        type="button"
        disabled={busyVariant !== null}
        onClick={() => void handleClick("original")}
        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--color-accent-primary)] px-4 py-3 text-sm font-semibold text-black transition hover:opacity-90 disabled:opacity-60"
      >
        {busyVariant === "original" ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Download className="h-4 w-4" />
        )}
        <span>
          {busyVariant === "original"
            ? "Preparando download..."
            : "Baixar Original Full-Res"}
        </span>
      </button>
      <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
        {width} × {height} px · JPEG · {sizeLabel}
      </p>
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={busyVariant !== null}
          onClick={() => void handleClick("4k")}
          className="cursor-pointer rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-2 text-center text-xs text-[var(--color-text-primary)] transition hover:border-[var(--color-accent-primary)] disabled:opacity-60"
        >
          {busyVariant === "4k" ? "Preparando..." : "Wallpaper 4K"}
        </button>
        <button
          type="button"
          disabled={busyVariant !== null}
          onClick={() => void handleClick("web")}
          className="cursor-pointer rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-2 text-center text-xs text-[var(--color-text-primary)] transition hover:border-[var(--color-accent-primary)] disabled:opacity-60"
        >
          {busyVariant === "web" ? "Preparando..." : "Web (1920px)"}
        </button>
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
