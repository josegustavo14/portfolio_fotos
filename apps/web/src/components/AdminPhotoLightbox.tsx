"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Archive,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Pencil,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { ExifData, PhotoStatus } from "@portfolio/shared";

export interface AdminLightboxPhoto {
  id: string;
  slug: string;
  title: string;
  originalFilename: string | null;
  status: PhotoStatus;
  width: number | null;
  height: number | null;
  fileSizeBytes: number | null;
  dominantHex: string | null;
  previewUrl: string | null;
  largePreviewUrl: string | null;
  exif: ExifData | null;
  trashExpiresAt?: string | null;
}

function formatDaysLeft(iso?: string | null): string {
  if (!iso) return "30 dias";
  const ms = new Date(iso).getTime() - Date.now();
  const days = Math.max(1, Math.ceil(ms / (24 * 60 * 60 * 1000)));
  return days === 1 ? "1 dia" : `${days} dias`;
}

function formatSize(bytes: number | null): string {
  if (!bytes) return "—";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function formatExifSummary(exif: ExifData | null): string | null {
  if (!exif) return null;
  const parts: string[] = [];
  if (exif.camera) parts.push(exif.camera);
  if (exif.focalLengthMm) parts.push(`${exif.focalLengthMm}mm`);
  if (exif.aperture) parts.push(exif.aperture);
  if (exif.shutterSpeed) parts.push(exif.shutterSpeed);
  if (exif.iso) parts.push(`ISO ${exif.iso}`);
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function AdminPhotoLightbox({
  photos,
  initialIndex,
  heading = "Visualização & Curadoria",
  defaultAutoAdvance = false,
  onClose,
  onToggleArchive,
  onRestore,
  onDelete,
  onEdit,
}: {
  photos: AdminLightboxPhoto[];
  initialIndex: number;
  heading?: string;
  defaultAutoAdvance?: boolean;
  onClose: () => void;
  onToggleArchive: (photo: AdminLightboxPhoto) => Promise<void>;
  onRestore?: (photo: AdminLightboxPhoto) => Promise<void>;
  onDelete: (photo: AdminLightboxPhoto, permanent: boolean) => Promise<void>;
  onEdit: (photo: AdminLightboxPhoto) => void;
}) {
  const [index, setIndex] = useState(() =>
    Math.max(0, Math.min(initialIndex, Math.max(0, photos.length - 1)))
  );
  const [autoAdvance, setAutoAdvance] = useState(defaultAutoAdvance);
  const [busyAction, setBusyAction] = useState<"status" | "delete" | null>(
    null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Keep index clamped if photos array shrinks after a delete
  useEffect(() => {
    if (photos.length === 0) {
      onClose();
      return;
    }
    if (index >= photos.length) {
      setIndex(photos.length - 1);
    }
  }, [photos.length, index, onClose]);

  const current = photos[index];

  // Clear inline delete confirmation when changing photo or after 4s
  useEffect(() => {
    setConfirmDeleteId(null);
  }, [current?.id]);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const t = setTimeout(() => setConfirmDeleteId(null), 4000);
    return () => clearTimeout(t);
  }, [confirmDeleteId]);

  // Preload neighbor high-res images for instant navigation
  useEffect(() => {
    const neighbors = [photos[index - 1], photos[index + 1]];
    for (const p of neighbors) {
      const src = p?.largePreviewUrl ?? p?.previewUrl;
      if (src) {
        const img = new window.Image();
        img.src = src;
      }
    }
  }, [index, photos]);

  // Lock page scroll while open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const goPrev = useCallback(() => {
    setIndex((i) => (i > 0 ? i - 1 : i));
  }, []);

  const goNext = useCallback(() => {
    setIndex((i) => (i < photos.length - 1 ? i + 1 : i));
  }, [photos.length]);

  const handleToggle = useCallback(async () => {
    if (!current || busyAction) return;
    if (current.status === "TRASHED") {
      if (!onRestore) return;
      setBusyAction("status");
      try {
        await onRestore(current);
      } finally {
        setBusyAction(null);
      }
      return;
    }
    if (current.status !== "READY" && current.status !== "ARCHIVED") return;
    setBusyAction("status");
    try {
      await onToggleArchive(current);
      if (autoAdvance && index < photos.length - 1) {
        setIndex((i) => Math.min(i + 1, photos.length - 1));
      }
    } finally {
      setBusyAction(null);
    }
  }, [current, busyAction, onRestore, onToggleArchive, autoAdvance, index, photos.length]);

  const handleDeleteClick = useCallback(async () => {
    if (!current || busyAction) return;
    const isPermanent = current.status === "TRASHED";
    if (isPermanent && confirmDeleteId !== current.id) {
      setConfirmDeleteId(current.id);
      return;
    }
    setBusyAction("delete");
    try {
      await onDelete(current, isPermanent);
      setConfirmDeleteId(null);
    } finally {
      setBusyAction(null);
    }
  }, [current, busyAction, confirmDeleteId, onDelete]);

  // Keyboard shortcuts: ← → P E Delete Esc
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.key.toLowerCase() === "p" || e.key === " ") {
        e.preventDefault();
        void handleToggle();
      } else if (e.key.toLowerCase() === "e" && current) {
        e.preventDefault();
        onEdit(current);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        void handleDeleteClick();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, goPrev, goNext, handleToggle, handleDeleteClick, current, onEdit]);

  if (!current) return null;

  const isArchived = current.status === "ARCHIVED";
  const isReady = current.status === "READY";
  const isTrashed = current.status === "TRASHED";
  const readyCount = photos.filter((p) => p.status === "READY").length;
  const archivedCount = photos.filter((p) => p.status === "ARCHIVED").length;
  const imgSrc = current.largePreviewUrl ?? current.previewUrl;
  const exifText = formatExifSummary(current.exif);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={heading}
      className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white backdrop-blur-md"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 md:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-[var(--color-accent-primary)]">
            <Sparkles className="h-4 w-4" />
            <span className="font-mono text-xs uppercase tracking-[0.12em]">
              {heading}
            </span>
          </div>
          <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 font-mono text-xs text-zinc-200">
            {index + 1} / {photos.length}
          </span>
          <span
            className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${
              isReady
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : isArchived
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                  : isTrashed
                    ? "border-red-500/40 bg-red-500/15 text-red-300"
                    : "border-zinc-600 bg-zinc-800 text-zinc-300"
            }`}
          >
            {isReady
              ? "● PUBLICADA NO PORTFÓLIO"
              : isArchived
                ? "◫ ARQUIVADA (OCULTA)"
                : isTrashed
                  ? `🗑 LIXEIRA · EXCLUI EM ${formatDaysLeft(current.trashExpiresAt).toUpperCase()}`
                  : current.status}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2 font-mono text-[11px] text-zinc-400 sm:flex">
            <span className="text-emerald-400">{readyCount} publicada(s)</span>
            <span>·</span>
            <span className="text-amber-300">{archivedCount} arquivada(s)</span>
          </div>

          <label className="hidden cursor-pointer items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-300 md:flex">
            <input
              type="checkbox"
              checked={autoAdvance}
              onChange={(e) => setAutoAdvance(e.target.checked)}
              className="h-3.5 w-3.5 accent-[var(--color-accent-primary)]"
            />
            <span>Avançar ao decidir</span>
          </label>

          <button
            type="button"
            onClick={onClose}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-zinc-200 transition hover:bg-white/15"
          >
            <X className="h-4 w-4" />
            <span className="hidden sm:inline">Fechar</span>
          </button>
        </div>
      </div>

      {/* Main Large Photo Stage */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-12 py-4 md:px-20">
        {index > 0 && (
          <button
            type="button"
            onClick={goPrev}
            aria-label="Foto anterior"
            className="absolute left-3 z-10 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/60 text-white transition hover:border-white/40 hover:bg-black/90 md:left-5"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}

        {imgSrc ? (
          <img
            key={current.id}
            src={imgSrc}
            alt={current.title}
            className="max-h-full max-w-full rounded-md object-contain shadow-2xl select-none"
          />
        ) : (
          <div
            className="flex h-64 w-96 items-center justify-center rounded-lg border border-white/10 text-sm text-zinc-400"
            style={{ backgroundColor: current.dominantHex ?? "#18181b" }}
          >
            Preview indisponível
          </div>
        )}

        {index < photos.length - 1 && (
          <button
            type="button"
            onClick={goNext}
            aria-label="Próxima foto"
            className="absolute right-3 z-10 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/60 text-white transition hover:border-white/40 hover:bg-black/90 md:right-5"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>

      {/* Info + Primary Curation Actions */}
      <div className="border-t border-white/10 bg-zinc-950/95 px-4 py-3 md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <p className="truncate text-sm font-medium text-white">
              {current.title}
            </p>
            <p className="truncate font-mono text-[11px] text-zinc-400">
              {current.width && current.height
                ? `${current.width}×${current.height}`
                : "—"}{" "}
              · {formatSize(current.fileSizeBytes)}
              {exifText ? ` · ${exifText}` : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isTrashed && onRestore && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleToggle()}
                className="flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-black transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {busyAction === "status" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RotateCcw className="h-4 w-4" />
                )}
                <span>Restaurar da Lixeira</span>
                <kbd className="hidden rounded bg-black/20 px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                  P
                </kbd>
              </button>
            )}

            {(isArchived || isReady) && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleToggle()}
                className={`flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                  isArchived
                    ? "bg-emerald-500 text-black hover:bg-emerald-400"
                    : "border border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                }`}
              >
                {busyAction === "status" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isArchived ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Archive className="h-4 w-4" />
                )}
                <span>
                  {isArchived ? "Publicar no Portfólio" : "Arquivar (Ocultar)"}
                </span>
                <kbd className="hidden rounded bg-black/20 px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                  P
                </kbd>
              </button>
            )}

            {isArchived && index < photos.length - 1 && (
              <button
                type="button"
                onClick={goNext}
                className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-200 transition hover:bg-white/15"
              >
                <span>Manter Arquivada</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}

            {!isTrashed && (
              <button
                type="button"
                onClick={() => onEdit(current)}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-200 transition hover:bg-white/15"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Editar</span>
              </button>
            )}

            {isReady && (
              <Link
                href={`/foto/${current.slug}`}
                target="_blank"
                className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-300 transition hover:bg-white/15 hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Ver no site</span>
              </Link>
            )}

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleDeleteClick()}
              className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition disabled:opacity-50 ${
                confirmDeleteId === current.id
                  ? "border-red-500 bg-red-600 text-white hover:bg-red-500"
                  : "border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20"
              }`}
              title={
                isTrashed
                  ? "Apagar permanentemente do banco e do R2"
                  : "Mover para a Lixeira (mantida por 30 dias)"
              }
            >
              {busyAction === "delete" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              <span>
                {isTrashed
                  ? confirmDeleteId === current.id
                    ? "Confirmar exclusão definitiva?"
                    : "Excluir de vez"
                  : "Mover p/ Lixeira"}
              </span>
            </button>
          </div>
        </div>

        {/* Filmstrip */}
        {photos.length > 1 && (
          <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
            {photos.map((p, i) => {
              const active = i === index;
              const pReady = p.status === "READY";
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setIndex(i)}
                  className={`relative h-14 w-14 shrink-0 cursor-pointer overflow-hidden rounded-md border-2 transition ${
                    active
                      ? "border-[var(--color-accent-primary)] scale-105"
                      : pReady
                        ? "border-emerald-500/50 opacity-80 hover:opacity-100"
                        : "border-white/10 opacity-50 hover:opacity-90"
                  }`}
                  style={{ backgroundColor: p.dominantHex ?? "#18181b" }}
                  title={`${p.title} (${pReady ? "Publicada" : "Arquivada"})`}
                >
                  {p.previewUrl && (
                    <img
                      src={p.previewUrl}
                      alt={p.title}
                      className="h-full w-full object-cover"
                    />
                  )}
                  {pReady && (
                    <span className="absolute right-1 bottom-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-black">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <p className="mt-2 hidden font-mono text-[10px] text-zinc-500 md:block">
          Atalhos: ← / → navegar · P ou Espaço{" "}
          {isTrashed ? "restaurar" : "publicar/arquivar"} · E editar · Del{" "}
          {isTrashed ? "excluir de vez (2×)" : "mover p/ lixeira"} · Esc fechar
        </p>
      </div>
    </div>
  );
}
