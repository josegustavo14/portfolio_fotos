"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Moon, Sparkles, Sun } from "lucide-react";
import { LUMINANCE_THRESHOLDS } from "@portfolio/shared";
import { Header } from "@/components/Header";
import { usePortfolioTheme } from "@/components/ThemeProvider";
import { DEMO_PHOTOS } from "@/lib/demo-photos";

export default function GaleriaPage() {
  const { theme, setTheme } = usePortfolioTheme();
  const [query, setQuery] = useState("");
  const [selectedHue, setSelectedHue] = useState<string>("all");

  const filteredPhotos = useMemo(() => {
    return DEMO_PHOTOS.filter((p) => {
      const matchesLuminance =
        theme === "dark"
          ? p.luminance <= LUMINANCE_THRESHOLDS.darkMax
          : p.luminance >= LUMINANCE_THRESHOLDS.lightMin;

      const matchesQuery =
        query.trim() === "" ||
        p.title.toLowerCase().includes(query.toLowerCase()) ||
        p.caption.toLowerCase().includes(query.toLowerCase()) ||
        p.tags.some((t) => t.toLowerCase().includes(query.toLowerCase()));

      const matchesHue =
        selectedHue === "all" || p.dominantHex === selectedHue;

      return matchesLuminance && matchesQuery && matchesHue;
    }).sort((a, b) => a.dominantHue - b.dominantHue);
  }, [theme, query, selectedHue]);

  const swatches = useMemo(() => {
    const base = DEMO_PHOTOS.filter((p) =>
      theme === "dark"
        ? p.luminance <= LUMINANCE_THRESHOLDS.darkMax
        : p.luminance >= LUMINANCE_THRESHOLDS.lightMin
    );
    return base.map((p) => ({ hex: p.dominantHex, label: p.title }));
  }, [theme]);

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas)]">
      <Header />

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
                setSelectedHue("all");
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
                setSelectedHue("all");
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
          <div className="flex items-center gap-2.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-4 py-2.5">
            <Sparkles className="h-4 w-4 text-[var(--color-accent-primary)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Busca semântica: tente "chuva", "nevoa", "dunas" ou "retrato"...'
              className="w-full bg-transparent text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[11px] font-semibold tracking-[0.08em] text-[var(--color-text-muted)] uppercase">
              Grade de Cor:
            </span>
            <button
              type="button"
              onClick={() => setSelectedHue("all")}
              className={`cursor-pointer rounded-full border px-3 py-1 font-mono text-xs transition ${
                selectedHue === "all"
                  ? "border-[var(--color-accent-primary)] bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)]"
                  : "border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]"
              }`}
            >
              Todas ({swatches.length})
            </button>
            {swatches.map((sw) => (
              <button
                key={sw.hex}
                type="button"
                onClick={() => setSelectedHue(sw.hex)}
                className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1 font-mono text-xs transition ${
                  selectedHue === sw.hex
                    ? "border-[var(--color-accent-primary)] bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)]"
                    : "border-[var(--color-border-subtle)] text-[var(--color-text-secondary)]"
                }`}
              >
                <span
                  className="h-3 w-3 rounded-full border border-white/10"
                  style={{ backgroundColor: sw.hex }}
                />
                <span>{sw.hex}</span>
              </button>
            ))}
          </div>
        </div>

        <section className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredPhotos.map((photo) => (
            <Link key={photo.id} href={`/foto/${photo.id}`} className="group block">
              <div
                className="relative aspect-[4/5] overflow-hidden rounded border border-[var(--color-border-subtle)] transition group-hover:border-[var(--color-accent-primary)]"
                style={{
                  background: `linear-gradient(135deg, ${photo.gradient[0]} 0%, ${photo.gradient[1]} 55%, ${photo.gradient[2]} 100%)`,
                }}
              >
                <div className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-black/75 px-2.5 py-1 font-mono text-[11px] text-white">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: photo.dominantHex }}
                  />
                  <span>L {photo.luminance.toFixed(2)}</span>
                </div>
              </div>
              <div className="mt-2.5 flex items-center justify-between">
                <span className="text-sm text-[var(--color-text-primary)]">
                  {photo.title}
                </span>
                <span className="font-mono text-xs text-[var(--color-text-muted)]">
                  {photo.exif.focalLengthMm}mm · {photo.exif.aperture}
                </span>
              </div>
            </Link>
          ))}
        </section>
      </main>
    </div>
  );
}
