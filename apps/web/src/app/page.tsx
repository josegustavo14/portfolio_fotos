import Link from "next/link";
import { dailyShuffle, getDailyDateKey } from "@portfolio/shared";
import { Header } from "@/components/Header";
import { DEMO_PHOTOS } from "@/lib/demo-photos";

export const revalidate = 3600;

export default function HomePage() {
  const dateKey = getDailyDateKey();
  const dailySelection = dailyShuffle(DEMO_PHOTOS, dateKey);

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas)]">
      <Header />

      <main className="mx-auto max-w-[1440px] px-6 py-14 md:px-16">
        <section className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="space-y-3">
            <p className="font-sans text-[11px] font-semibold tracking-[0.12em] text-[var(--color-accent-primary)] uppercase">
              Edição de Hoje · {dateKey}
            </p>
            <h1 className="font-serif text-5xl tracking-tight text-[var(--color-text-primary)] md:text-6xl">
              Seleção Aleatória Diária
            </h1>
            <p className="max-w-2xl text-[15px] text-[var(--color-text-secondary)]">
              Fotografias escolhidas deterministicamente para hoje — misturando
              luz alta, sombras profundas e séries autorais.
            </p>
          </div>

          <Link
            href="/galeria"
            className="inline-flex items-center gap-2 self-start rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-5 py-3 text-sm text-[var(--color-accent-primary)] transition hover:border-[var(--color-accent-primary)] md:self-auto"
          >
            Explorar por Luz &amp; Cor →
          </Link>
        </section>

        <section className="columns-1 gap-6 space-y-7 sm:columns-2 lg:columns-3">
          {dailySelection.map((photo) => (
            <Link
              key={photo.id}
              href={`/foto/${photo.id}`}
              className="group block break-inside-avoid"
            >
              <div
                className={`relative overflow-hidden rounded border border-[var(--color-border-subtle)] transition duration-300 group-hover:border-[var(--color-accent-primary)] ${
                  photo.aspect === "portrait" ? "aspect-[4/5]" : "aspect-[4/3]"
                }`}
                style={{
                  background: `linear-gradient(135deg, ${photo.gradient[0]} 0%, ${photo.gradient[1]} 55%, ${photo.gradient[2]} 100%)`,
                }}
              >
                <div className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-black/75 px-2.5 py-1 font-mono text-[11px] text-white backdrop-blur-sm">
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

      <footer className="border-t border-[var(--color-border-subtle)]">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-2 px-6 py-7 text-xs text-[var(--color-text-muted)] sm:flex-row md:px-16">
          <span>© 2026 José Alencar · Fotografia Autoral</span>
          <span className="font-mono uppercase">
            Curadoria determinística · seed {dateKey}
          </span>
        </div>
      </footer>
    </div>
  );
}
