"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import type { DownloadVariant } from "@portfolio/shared";
import { createZipBlob, type ZipEntryInput } from "@/lib/zip-store";

interface AlbumDownloadButtonProps {
  slug: string;
  photoCount: number;
}

export function AlbumDownloadButton({
  slug,
  photoCount,
}: AlbumDownloadButtonProps) {
  const [variant, setVariant] = useState<DownloadVariant>("original");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (photoCount === 0) return null;

  const handleDownload = async () => {
    setError(null);
    setStatus("Preparando álbum...");

    try {
      const res = await fetch(
        `/api/albums/${encodeURIComponent(slug)}/download`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ variant }),
        }
      );
      if (!res.ok) {
        throw new Error("Não foi possível preparar o download do álbum.");
      }

      const data = (await res.json()) as {
        albumSlug: string;
        files: { filename: string; url: string }[];
      };

      if (data.files.length === 0) {
        throw new Error("Nenhuma foto disponível para download.");
      }

      const entries: ZipEntryInput[] = [];

      for (let i = 0; i < data.files.length; i++) {
        const file = data.files[i]!;
        setStatus(`Baixando ${i + 1} de ${data.files.length}...`);
        const imgRes = await fetch(file.url);
        if (!imgRes.ok) {
          throw new Error(`Erro ao baixar ${file.filename}`);
        }
        const buf = await imgRes.arrayBuffer();
        entries.push({ name: file.filename, data: new Uint8Array(buf) });
      }

      setStatus("Montando arquivo .zip...");
      const zipBlob = createZipBlob(entries);
      const objectUrl = URL.createObjectURL(zipBlob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = `jose-alencar-${data.albumSlug}-${variant}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
      setStatus(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao baixar álbum.");
      setStatus(null);
    }
  };

  return (
    <div className="flex w-full flex-col items-stretch gap-2 md:w-auto md:items-end">
      <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center md:w-auto">
        <select
          value={variant}
          disabled={Boolean(status)}
          onChange={(e) => setVariant(e.target.value as DownloadVariant)}
          aria-label="Qualidade do download do álbum"
          className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-2.5 font-mono text-xs text-[var(--color-text-secondary)] focus:border-[var(--color-accent-primary)] focus:outline-none disabled:opacity-60"
        >
          <option value="original">Original (Máxima)</option>
          <option value="4k">4K (3840px)</option>
          <option value="web">Web (1920px)</option>
        </select>

        <button
          type="button"
          disabled={Boolean(status)}
          onClick={() => void handleDownload()}
          className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--color-accent-primary)] px-4 py-2.5 text-sm font-semibold text-black transition active:scale-95 hover:opacity-90 disabled:cursor-wait disabled:opacity-70"
        >
          {status ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{status}</span>
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              <span>Baixar álbum (.zip)</span>
            </>
          )}
        </button>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
