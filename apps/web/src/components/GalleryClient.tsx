"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Loader2, Moon, Sparkles, Sun, X } from "lucide-react";
import { LUMINANCE_THRESHOLDS } from "@portfolio/shared";
import { usePortfolioTheme } from "./ThemeProvider";
import { PhotoFeedItem } from "./PhotoFeedItem";
import { PhotoImage } from "./PhotoImage";
import type { PublicPhoto } from "@/lib/photos";
import { trackEvent } from "@/lib/track";

interface GalleryClientProps {
  initialPhotos: PublicPhoto[];
}

export function GalleryClient({ initialPhotos }: GalleryClientProps) {
  const { theme, setTheme } = usePortfolioTheme();
  const [query, setQuery] = useState("");
  const [selectedHex, setSelectedHex] = useState<string>("all");
  const [sortMode, setSortMode] = useState<"chromatic" | "recent">("chromatic");
  const [searchResults, setSearchResults] = useState<PublicPhoto[] | null>(null);
  const [searching, setSearching] = useState(false);

  // Debounced search via /api/photos/search
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSearchResults(null);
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
        trackEvent({
          eventType: "search",
          path: "/galeria",
          label: trimmed,
        });
      } catch (err) {
        if ((err as { name?: string }).name !== "AbortError") {
          setSearchResults(null);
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
        ? p.luminance < LUMINANCE_THRESHOLDS.lightMin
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
    <main className="mx-auto max-w-[1440px] space-y-6 px-4 pt-8 pb-28 sm:px-6 md:space-y-8 md:px-16 md:py-12">
      <div className="animate-mobile-enter flex flex-col justify-between gap-4 md:flex-row md:items-center md:gap-6">
        <div>
          <p className="font-sans text-[11px] font-semibold tracking-[0.12em] text-[var(--color-accent-primary)] uppercase">
            Galeria
          </p>
          <h1 className="mt-1 font-serif text-4xl text-[var(--color-text-primary)]">
            {theme === "dark" ? "Tons Escuros" : "Tons Claros"}
          </h1>
        </div>

        <div className="grid w-full grid-cols-2 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] p-1 font-mono text-xs md:inline-flex md:w-auto md:self-start">
          <button
            type="button"
            onClick={() => {
              setTheme("dark");
              setSelectedHex("all");
            }}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 py-2 transition active:scale-95 md:py-1.5 ${
              theme === "dark"
                ? "bg-[var(--color-accent-primary)] text-black"
                : "text-[var(--color-text-secondary)]"
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            <span>Escuras</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTheme("light");
              setSelectedHex("all");
            }}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 py-2 transition active:scale-95 md:py-1.5 ${
              theme === "light"
                ? "bg-[var(--color-accent-primary)] text-white"
                : "text-[var(--color-text-secondary)]"
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            <span>Claras</span>
          </button>
        </div>
      </div>

      <div className="space-y-3.5 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4 md:space-y-4 md:p-5">
        <div className="flex flex-col gap-2.5 md:flex-row md:gap-3">
          <div className="flex flex-1 items-center gap-2.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-3.5 py-2.5 focus-within:border-[var(--color-accent-primary)] md:px-4">
            {searching ? (
              <Loader2 className="h-4 w-4 animate-spin text-[var(--color-accent-primary)]" />
            ) : (
              <Sparkles className="h-4 w-4 text-[var(--color-accent-primary)]" />
            )}
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar fotografias..."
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
            onChange={(e) => {
              const next = e.target.value as "chromatic" | "recent";
              setSortMode(next);
              trackEvent({
                eventType: "filter",
                path: "/galeria",
                label: `ordem:${next}`,
              });
            }}
            aria-label="Ordenação da galeria"
            className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-3.5 py-2.5 font-mono text-xs text-[var(--color-text-secondary)] focus:border-[var(--color-accent-primary)] focus:outline-none md:px-4"
          >
            <option value="chromatic">Ordenar: Por Cor</option>
            <option value="recent">Ordenar: Mais Recentes</option>
          </select>
        </div>

        {/* Horizontally swipeable on mobile, wrapped on desktop */}
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5 md:flex-wrap md:overflow-visible md:pb-0">
          <span className="mr-1 shrink-0 text-[11px] font-semibold tracking-[0.08em] text-[var(--color-text-muted)] uppercase">
            Cor:
          </span>
          <button
            type="button"
            onClick={() => setSelectedHex("all")}
            className={`shrink-0 cursor-pointer rounded-full border px-3 py-1.5 font-mono text-xs transition active:scale-95 md:py-1 ${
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
              onClick={() => {
                setSelectedHex(sw.hex);
                trackEvent({
                  eventType: "filter",
                  path: "/galeria",
                  label: `cor:${sw.hex}`,
                });
              }}
              className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 font-mono text-xs transition active:scale-95 md:py-1 ${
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
      </div>

      {visiblePhotos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-6 py-16 text-center md:px-8">
          <p className="font-serif text-3xl text-[var(--color-text-primary)]">
            {initialPhotos.length === 0
              ? "Nenhuma fotografia publicada ainda"
              : "Nenhuma foto encontrada"}
          </p>
          <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
            {initialPhotos.length === 0
              ? "Em breve novas fotografias estarão disponíveis por aqui."
              : "Experimente alternar entre fotos escuras e claras ou limpar os filtros."}
          </p>
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-9 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
          {visiblePhotos.map((photo, idx) => (
            <PhotoFeedItem key={photo.id}>
              <Link
                href={`/foto/${photo.slug}`}
                className="group block active:opacity-90"
              >
                <div className="relative aspect-[4/5] overflow-hidden rounded-lg border border-[var(--color-border-subtle)] transition group-hover:border-[var(--color-accent-primary)] md:rounded">
                  <PhotoImage photo={photo} priority={idx < 2} />
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2 px-0.5">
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
            </PhotoFeedItem>
          ))}
        </section>
      )}
    </main>
  );
}
