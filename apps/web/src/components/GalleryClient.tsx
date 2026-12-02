"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Loader2, Moon, Sparkles, Sun, X } from "lucide-react";
import { LUMINANCE_THRESHOLDS } from "@portfolio/shared";
import { usePortfolioTheme } from "./ThemeProvider";
import { PhotoImage } from "./PhotoImage";
import type { PublicPhoto } from "@/lib/photos";

interface GalleryClientProps {
  initialPhotos: PublicPhoto[];
}

export function GalleryClient({ initialPhotos }: GalleryClientProps) {
  const { theme, setTheme } = usePortfolioTheme();
  const [query, setQuery] = useState("");
  const [selectedHex, setSelectedHex] = useState<string>("all");
  const [sortMode, setSortMode] = useState<"chromatic" | "recent">("chromatic");
  const [searchResults, setSearchResults] = useState<PublicPhoto[] | null>(null);
  const [searchEngine, setSearchEngine] = useState<"semantic" | "lexical" | null>(
    null
  );
  const [searching, setSearching] = useState(false);

  // Debounced semantic/lexical search via /api/photos/search
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSearchResults(null);
      setSearchEngine(null);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/photos/search?q=${encodeURIComponent(trimmed)}&mode=${theme}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error("Search failed");
        const data = (await res.json()) as {
          mode: "semantic" | "lexical";
          photos: PublicPhoto[];
        };
        setSearchResults(data.photos);
        setSearchEngine(data.mode);
      } catch (err) {
        if ((err as { name?: string }).name !== "AbortError") {
          setSearchResults(null);
          setSearchEngine(null);
        }
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, theme]);

  // Luminance-matched pool for the current Dark/Light mode
  const tonalPool = useMemo(() => {
    const source = searchResults ?? initialPhotos;
    return source.filter((p) =>
      theme === "dark"
        ? p.luminance <= LUMINANCE_THRESHOLDS.darkMax
        : p.luminance >= LUMINANCE_THRESHOLDS.lightMin
    );
  }, [initialPhotos, searchResults, theme]);

  // Unique color chips ordered by OKLCH hue
  const colorSwatches = useMemo(() => {
    const map = new Map<string, { hex: string; hue: number; count: number }>();
    for (const p of tonalPool) {
      const existing = map.get(p.dominantHex);
      if (existing) {
        existing.count++;
      } else {
        map.set(p.dominantHex, {
          hex: p.dominantHex,
          hue: p.dominantHue,
          count: 1,
        });
      }
    }
    return [...map.values()].sort((a, b) => a.hue - b.hue).slice(0, 10);
  }, [tonalPool]);

  const visiblePhotos = useMemo(() => {
    const byColor =
      selectedHex === "all"
        ? tonalPool
        : tonalPool.filter((p) => p.dominantHex === selectedHex);

    if (searchResults) {
      // Preserve semantic relevance order when searching
      return byColor;
    }

    if (sortMode === "chromatic") {
      return [...byColor].sort(
        (a, b) => a.dominantHue - b.dominantHue || a.luminance - b.luminance
      );
    }

    return [...byColor].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [tonalPool, selectedHex, sortMode, searchResults]);

  return (
    <main className="mx-auto max-w-[1440px] space-y-8 px-6 py-12 md:px-16">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
        <div>
          <p className="font-sans text-[11px] font-semibold tracking-[0.12em] text-[var(--color-accent-primary)] uppercase">
            Galeria por Luz &amp; Cor
          </p>
          <h1 className="mt-1 font-serif text-4xl text-[var(--color-text-primary)]">
            {theme === "dark"
              ? "Chave Escura · Low-Key (L ≤ 0.45)"
              : "Chave Clara · High-Key (L ≥ 0.55)"}
          </h1>
        </div>

        <div className="inline-flex self-start rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] p-1 font-mono text-xs">
          <button
            type="button"
            onClick={() => {
              setTheme("dark");
              setSelectedHex("all");
            }}
            className={`flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 transition ${
              theme === "dark"
                ? "bg-[var(--color-accent-primary)] text-black"
                : "text-[var(--color-text-secondary)]"
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            <span>Dark · Baixa Luz</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTheme("light");
              setSelectedHex("all");
            }}
            className={`flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 transition ${
              theme === "light"
                ? "bg-[var(--color-accent-primary)] text-white"
                : "text-[var(--color-text-secondary)]"
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            <span>Light · Alta Luz</span>
          </button>
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-5">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="flex flex-1 items-center gap-2.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-4 py-2.5 focus-within:border-[var(--color-accent-primary)]">
            {searching ? (
              <Loader2 className="h-4 w-4 animate-spin text-[var(--color-accent-primary)]" />
            ) : (
              <Sparkles className="h-4 w-4 text-[var(--color-accent-primary)]" />
            )}
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Busca semântica: tente "chuva à noite", "névoa", "arquitetura"...'
              className="w-full bg-transparent text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Limpar busca"
                className="cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <select
            value={sortMode}
            onChange={(e) =>
              setSortMode(e.target.value as "chromatic" | "recent")
            }
            aria-label="Ordenação da galeria"
            className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-4 py-2.5 font-mono text-xs text-[var(--color-text-secondary)] focus:border-[var(--color-accent-primary)] focus:outline-none"
          >
            <option value="chromatic">Ordenar: Espectro Cromático (OKLCH)</option>
            <option value="recent">Ordenar: Mais Recentes</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[11px] font-semibold tracking-[0.08em] text-[var(--color-text-muted)] uppercase">
              Grade de Cor:
            </span>
            <button
              type="button"
              onClick={() => setSelectedHex("all")}
              className={`cursor-pointer rounded-full border px-3 py-1 font-mono text-xs transition ${
                selectedHex === "all"
                  ? "border-[var(--color-accent-primary)] bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)]"
                  : "border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]"
              }`}
            >
              Todas ({tonalPool.length})
            </button>
            {colorSwatches.map((sw) => (
              <button
                key={sw.hex}
                type="button"
                onClick={() => setSelectedHex(sw.hex)}
                className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1 font-mono text-xs transition ${
                  selectedHex === sw.hex
                    ? "border-[var(--color-accent-primary)] bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)]"
                    : "border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]"
                }`}
              >
                <span
                  className="h-3 w-3 rounded-full border border-white/15"
                  style={{ backgroundColor: sw.hex }}
                />
                <span>{sw.hex}</span>
              </button>
            ))}
          </div>

          {searchEngine && (
            <span className="font-mono text-[11px] text-[var(--color-accent-primary)]">
              {searchEngine === "semantic"
                ? "✦ Busca vetorial (pgvector)"
                : "Busca por texto & tags"}
            </span>
          )}
        </div>
      </div>

      {visiblePhotos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-8 py-16 text-center">
          <p className="font-serif text-3xl text-[var(--color-text-primary)]">
            {initialPhotos.length === 0
              ? "Nenhuma fotografia publicada ainda"
              : "Nenhuma foto encontrada neste filtro"}
          </p>
          <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
            {initialPhotos.length === 0
              ? "Envie suas primeiras fotos no painel /admin e rode o worker local no Mac para processá-las."
              : "Experimente alternar entre Dark/Light, limpar a busca ou escolher outra cor na grade."}
          </p>
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {visiblePhotos.map((photo) => (
            <Link
              key={photo.id}
              href={`/foto/${photo.slug}`}
              className="group block"
            >
              <div className="relative aspect-[4/5] overflow-hidden rounded border border-[var(--color-border-subtle)] transition group-hover:border-[var(--color-accent-primary)]">
                <PhotoImage photo={photo} />
                <div className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-black/75 px-2.5 py-1 font-mono text-[11px] text-white backdrop-blur-sm">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: photo.dominantHex }}
                  />
                  <span>L {photo.luminance.toFixed(2)}</span>
                </div>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span className="truncate text-sm text-[var(--color-text-primary)]">
                  {photo.title}
                </span>
                <span className="shrink-0 font-mono text-xs text-[var(--color-text-muted)]">
                  {[
                    photo.exif?.focalLengthMm
                      ? `${photo.exif.focalLengthMm}mm`
                      : null,
                    photo.exif?.aperture ?? null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </span>
              </div>
            </Link>
          ))}
        </section>
      )}
    </main>
  );
}
