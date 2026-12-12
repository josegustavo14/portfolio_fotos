"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";

export interface CameraSyncLiveStatus {
  state:
    | "detecting"
    | "downloading"
    | "processing"
    | "deleting"
    | "done"
    | "error";
  cameraName: string;
  totalFiles: number;
  completedFiles: number;
  uploaded: number;
  duplicates: number;
  failed: number;
  deleted: number;
  currentFile: string | null;
  message: string;
  updatedAt?: string;
}

const ACTIVE_STATES = new Set<CameraSyncLiveStatus["state"]>([
  "detecting",
  "downloading",
  "processing",
  "deleting",
]);

function formatRelativeTime(iso?: string): string {
  if (!iso) return "";
  const diffSec = Math.max(
    0,
    Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  );
  if (diffSec < 15) return "agora";
  if (diffSec < 60) return `há ${diffSec}s`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `há ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `há ${hours}h`;
  return new Date(iso).toLocaleDateString("pt-BR");
}

function isStaleActive(status: CameraSyncLiveStatus): boolean {
  if (!ACTIVE_STATES.has(status.state) || !status.updatedAt) return false;
  return Date.now() - new Date(status.updatedAt).getTime() > 3 * 60 * 1000;
}

export function CameraSyncLiveBanner({
  onRefresh,
  onOpenCuration,
}: {
  onRefresh: () => void | Promise<void>;
  onOpenCuration?: () => void;
}) {
  const [status, setStatus] = useState<CameraSyncLiveStatus | null>(null);
  const [dismissing, setDismissing] = useState(false);
  const prevUploadedRef = useRef<number>(0);
  const prevStateRef = useRef<CameraSyncLiveStatus["state"] | null>(null);

  const poll = useCallback(async () => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") {
      return;
    }
    try {
      const res = await fetch("/api/admin/camera-sync/status", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { status: CameraSyncLiveStatus | null };
      const next = data.status;
      setStatus(next);

      if (next) {
        const wasActive =
          prevStateRef.current !== null &&
          ACTIVE_STATES.has(prevStateRef.current);
        const uploadedIncreased = next.uploaded > prevUploadedRef.current;
        const justFinished = wasActive && next.state === "done";

        if (uploadedIncreased || justFinished) {
          void onRefresh();
        }

        prevUploadedRef.current = next.uploaded;
        prevStateRef.current = next.state;
      } else {
        prevUploadedRef.current = 0;
        prevStateRef.current = null;
      }
    } catch {
      // Silent network retry on next tick
    }
  }, [onRefresh]);

  useEffect(() => {
    void poll();
  }, [poll]);

  const active = Boolean(
    status && ACTIVE_STATES.has(status.state) && !isStaleActive(status)
  );

  useEffect(() => {
    const intervalMs = active ? 2000 : 6000;
    const id = setInterval(() => {
      void poll();
    }, intervalMs);
    return () => clearInterval(id);
  }, [active, poll]);

  const handleDismiss = async () => {
    setDismissing(true);
    try {
      await fetch("/api/admin/camera-sync/status", { method: "DELETE" });
      setStatus(null);
    } finally {
      setDismissing(false);
    }
  };

  if (!status) return null;

  const isError = status.state === "error";
  const pct =
    status.totalFiles > 0
      ? Math.min(
          100,
          Math.round((status.completedFiles / status.totalFiles) * 100)
        )
      : status.state === "done"
        ? 100
        : 15;

  const stageLabel =
    status.state === "detecting"
      ? "Câmera conectada"
      : status.state === "downloading"
        ? "Baixando da câmera"
        : status.state === "processing"
          ? "Enviando para o portfólio"
          : status.state === "deleting"
            ? "Limpando câmera"
            : status.state === "error"
              ? "Erro no Auto-Sync"
              : "Último sync concluído";

  return (
    <div
      className={`rounded-xl border p-4 transition ${
        active
          ? "border-[var(--color-accent-primary)]/60 bg-[var(--color-bg-surface)]"
          : isError
            ? "border-red-500/40 bg-red-500/5"
            : "border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
              active
                ? "border-[var(--color-accent-primary)]/40 bg-[var(--color-accent-primary)]/15 text-[var(--color-accent-primary)]"
                : isError
                  ? "border-red-500/40 bg-red-500/10 text-red-400"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
            }`}
          >
            {active ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isError ? (
              <AlertTriangle className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider text-[var(--color-accent-primary)]">
                <Camera className="h-3 w-3" />
                {status.cameraName}
              </span>
              <span className="text-[11px] text-[var(--color-text-muted)]">
                · {stageLabel}
              </span>
              {status.updatedAt && (
                <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                  · {formatRelativeTime(status.updatedAt)}
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs text-[var(--color-text-primary)]">
              {status.message}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
            {status.totalFiles > 0 && active && (
              <span className="rounded border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-2 py-0.5 text-[var(--color-text-primary)]">
                {status.completedFiles}/{status.totalFiles}
              </span>
            )}
            {status.uploaded > 0 && (
              <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-400">
                +{status.uploaded} enviada(s)
              </span>
            )}
            {status.duplicates > 0 && (
              <span className="rounded border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-2 py-0.5 text-[var(--color-text-secondary)]">
                {status.duplicates} duplicada(s)
              </span>
            )}
            {status.deleted > 0 && (
              <span className="rounded border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-2 py-0.5 text-[var(--color-text-muted)]">
                {status.deleted} removida(s)
              </span>
            )}
            {status.failed > 0 && (
              <span className="rounded border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-red-400">
                {status.failed} falha(s)
              </span>
            )}
          </div>

          {!active && status.state === "done" && status.uploaded > 0 && onOpenCuration && (
            <button
              type="button"
              onClick={onOpenCuration}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--color-accent-primary)] px-3 py-1.5 text-xs font-semibold text-black transition hover:opacity-90"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Selecionar Melhores</span>
            </button>
          )}

          {!active && (
            <button
              type="button"
              disabled={dismissing}
              onClick={() => void handleDismiss()}
              aria-label="Dispensar aviso de sync"
              className="cursor-pointer rounded-md p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-elevated)] hover:text-[var(--color-text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {active && (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-elevated)]">
          <div
            className="h-full rounded-full bg-[var(--color-accent-primary)] transition-all duration-300"
            style={{ width: `${Math.max(8, pct)}%` }}
          />
        </div>
      )}
    </div>
  );
}
