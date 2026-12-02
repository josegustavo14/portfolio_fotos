"use client";

import { useState } from "react";
import Link from "next/link";
import { UploadCloud } from "lucide-react";

interface UploadItem {
  id: string;
  filename: string;
  sizeMb: string;
  status: string;
  progress: number;
  steps: string[];
}

const INITIAL_QUEUE: UploadItem[] = [
  {
    id: "demo-1",
    filename: "DSC04821.jpg",
    sizeMb: "18.4 MB · 6000×4000",
    status: "● PRONTO · PUBLICADO",
    progress: 100,
    steps: [
      "✓ R2 Multipart",
      "✓ EXIF & GPS Strip",
      "✓ AVIF/WebP/4K",
      "✓ OKLCH (L 0.21) & Hist",
      "✓ Gemini Tags + pgvector",
    ],
  },
  {
    id: "demo-2",
    filename: "DSC04822.jpg",
    sizeMb: "21.6 MB · 6000×4000",
    status: "◐ PROCESSANDO GEMINI IA (78%)",
    progress: 78,
    steps: [
      "✓ R2 Multipart",
      "✓ EXIF & GPS Strip",
      "✓ AVIF/WebP/4K",
      "✓ OKLCH (L 0.84) & Hist",
      "◌ Gemini Tags + pgvector...",
    ],
  },
];

export default function AdminPage() {
  const [queue, setQueue] = useState<UploadItem[]>(INITIAL_QUEUE);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    for (const file of Array.from(files)) {
      const tempId = crypto.randomUUID();
      const sizeMb = `${(file.size / (1024 * 1024)).toFixed(1)} MB`;

      setQueue((prev) => [
        {
          id: tempId,
          filename: file.name,
          sizeMb,
          status: "↑ INICIANDO MULTIPART R2...",
          progress: 15,
          steps: ["↑ Solicitando Presigned URLs..."],
        },
        ...prev,
      ]);

      try {
        const initRes = await fetch("/api/admin/uploads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "init",
            filename: file.name,
            contentType: file.type || "image/jpeg",
            fileSize: file.size,
          }),
        });

        if (!initRes.ok) throw new Error("Falha ao iniciar upload multipart");
        const { photoId, uploadId, key, partSize, parts } = (await initRes.json()) as {
          photoId: string;
          uploadId: string;
          key: string;
          partSize: number;
          parts: { partNumber: number; url: string }[];
        };

        const completedParts: { PartNumber: number; ETag: string }[] = [];

        for (let idx = 0; idx < parts.length; idx++) {
          const part = parts[idx]!;
          const start = idx * partSize;
          const end = Math.min(file.size, start + partSize);
          const chunk = file.slice(start, end);

          const putRes = await fetch(part.url, { method: "PUT", body: chunk });
          if (!putRes.ok) throw new Error(`Erro na parte ${part.partNumber}`);
          const etag = putRes.headers.get("ETag") ?? `"part-${part.partNumber}"`;
          completedParts.push({ PartNumber: part.partNumber, ETag: etag });

          const pct = Math.round(((idx + 1) / parts.length) * 75);
          setQueue((prev) =>
            prev.map((it) =>
              it.id === tempId
                ? {
                    ...it,
                    status: `↑ ENVIANDO MULTIPART (${idx + 1}/${parts.length})`,
                    progress: pct,
                    steps: [`↑ R2 Presigned Multipart (${pct}%)`, "○ Worker na fila"],
                  }
                : it
            )
          );
        }

        await fetch("/api/admin/uploads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "complete",
            photoId,
            uploadId,
            key,
            filename: file.name,
            parts: completedParts,
          }),
        });

        setQueue((prev) =>
          prev.map((it) =>
            it.id === tempId
              ? {
                  ...it,
                  status: "◐ NA FILA DO POSTGRES (RODE npm run worker:once NO MAC)",
                  progress: 85,
                  steps: [
                    "✓ R2 Multipart",
                    "◌ EXIF & GPS Strip",
                    "◌ AVIF/WebP/4K",
                    "◌ OKLCH & Histograma",
                    "◌ Gemini + pgvector",
                  ],
                }
              : it
          )
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : "Erro no upload";
        setQueue((prev) =>
          prev.map((it) =>
            it.id === tempId
              ? {
                  ...it,
                  status: `✕ ERRO: ${message}`,
                  progress: 100,
                  steps: ["Verifique se Postgres, Redis e MinIO estão rodando (npm run infra:up)"],
                }
              : it
          )
        );
      }
    }
  };

  return (
    <div className="flex min-h-screen bg-[var(--color-bg-canvas)]">
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-6 md:flex">
        <div className="space-y-8">
          <div>
            <p className="font-serif text-2xl text-[var(--color-text-primary)]">
              José Alencar
            </p>
            <p className="mt-1 text-[10px] font-semibold tracking-[0.14em] text-[var(--color-accent-primary)] uppercase">
              Studio · Admin Privado
            </p>
          </div>

          <nav className="space-y-1.5 text-sm">
            <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-3.5 py-2.5 text-[var(--color-text-primary)]">
              ↑ Upload &amp; Fila
            </div>
            <Link
              href="/galeria"
              className="block rounded-lg px-3.5 py-2.5 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-elevated)]"
            >
              ⊞ Ver Galeria
            </Link>
            <Link
              href="/albuns"
              className="block rounded-lg px-3.5 py-2.5 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-elevated)]"
            >
              ◫ Álbuns &amp; Séries
            </Link>
          </nav>
        </div>

        <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-4 font-mono text-xs">
          <p className="text-[10px] text-[var(--color-text-muted)] uppercase">
            Cloudflare R2 · Egress $0
          </p>
          <p className="mt-1.5 text-[var(--color-text-primary)]">
            Multipart Presigned
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
            Worker local Mac (R$ 0/mês)
          </p>
        </div>
      </aside>

      <main className="flex-1 space-y-8 p-6 md:p-12">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.12em] text-[var(--color-accent-primary)] uppercase">
              Ingestão &amp; Pipeline Assíncrono
            </p>
            <h1 className="mt-1 font-serif text-4xl text-[var(--color-text-primary)]">
              Enviar Novas Fotografias
            </h1>
          </div>
          <Link
            href="/"
            className="text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
          >
            ← Ver Portfólio Público
          </Link>
        </div>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            void handleFiles(e.dataTransfer.files);
          }}
          className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-12 text-center transition ${
            isDragging
              ? "border-[var(--color-accent-primary)] bg-[var(--color-bg-elevated)]"
              : "border-[var(--color-accent-primary)]/60 bg-[var(--color-bg-surface)] hover:border-[var(--color-accent-primary)]"
          }`}
        >
          <UploadCloud className="h-9 w-9 text-[var(--color-accent-primary)]" />
          <p className="text-lg font-medium text-[var(--color-text-primary)]">
            Arraste arquivos JPEG ou PNG em alta resolução aqui
          </p>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Upload multipart direto para Cloudflare R2 / MinIO via Presigned URLs · Remoção automática de GPS
          </p>
          <span className="font-mono text-xs text-[var(--color-accent-primary)]">
            Selecionar arquivos do computador
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png"
            multiple
            className="hidden"
            onChange={(e) => void handleFiles(e.target.files)}
          />
        </label>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold tracking-[0.08em] text-[var(--color-text-muted)] uppercase">
              Fila de Processamento (PostgreSQL → Worker Local no Mac)
            </h2>
            <span className="font-mono text-xs text-[var(--color-accent-primary)]">
              {queue.length} arquivo(s) na sessão
            </span>
          </div>

          {queue.map((item) => (
            <div
              key={item.id}
              className="space-y-2.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-[var(--color-text-primary)]">
                  {item.filename} ·{" "}
                  <span className="text-[var(--color-text-muted)]">{item.sizeMb}</span>
                </span>
                <span className="font-mono text-xs text-[var(--color-accent-primary)]">
                  {item.status}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-canvas)]">
                <div
                  className="h-full rounded-full bg-[var(--color-accent-primary)] transition-all"
                  style={{ width: `${item.progress}%` }}
                />
              </div>
              <div className="flex flex-wrap gap-3 font-mono text-[11px] text-[var(--color-text-muted)]">
                {item.steps.map((s) => (
                  <span key={s}>{s}</span>
                ))}
              </div>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
