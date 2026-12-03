"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Link2, Play } from "lucide-react";

interface AlbumFullscreenActionsProps {
  slug: string;
  intervalSec: number;
  photoCount: number;
}

export function AlbumFullscreenActions({
  slug,
  intervalSec,
  photoCount,
}: AlbumFullscreenActionsProps) {
  const [copied, setCopied] = useState(false);

  if (photoCount === 0) return null;

  const handleCopy = async () => {
    const url = `${window.location.origin}/albuns/${slug}/tela-cheia`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="flex w-full flex-wrap items-center gap-2 md:w-auto md:justify-end">
      <Link
        href={`/albuns/${slug}/tela-cheia`}
        className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-[var(--color-accent-primary)]/60 bg-[var(--color-bg-surface)] px-4 py-2.5 text-sm font-medium text-[var(--color-accent-primary)] transition active:scale-95 hover:border-[var(--color-accent-primary)] hover:bg-[var(--color-bg-elevated)] md:flex-initial"
      >
        <Play className="h-3.5 w-3.5" />
        <span>Tela cheia ({intervalSec}s)</span>
      </Link>

      <button
        type="button"
        onClick={() => void handleCopy()}
        className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3.5 py-2.5 font-mono text-xs text-[var(--color-text-secondary)] transition active:scale-95 hover:border-[var(--color-accent-primary)] hover:text-[var(--color-text-primary)]"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-400" />
            <span>Link copiado</span>
          </>
        ) : (
          <>
            <Link2 className="h-3.5 w-3.5" />
            <span>Copiar link</span>
          </>
        )}
      </button>
    </div>
  );
}
