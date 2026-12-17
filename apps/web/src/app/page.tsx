import Link from "next/link";
import { getDailyDateKey } from "@portfolio/shared";
import { Header } from "@/components/Header";
import { PhotoFeedItem } from "@/components/PhotoFeedItem";
import { PhotoImage } from "@/components/PhotoImage";
import { getDailyPhotos } from "@/lib/photos";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const dateKey = getDailyDateKey();
  const dailySelection = await getDailyPhotos(dateKey, 12);

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas)]">
      <Header />

      <main className="mx-auto max-w-[1440px] px-4 pt-8 pb-24 sm:px-6 md:px-16 md:py-14">
        <section className="animate-mobile-enter mb-8 flex flex-col justify-between gap-4 md:mb-12 md:flex-row md:items-end md:gap-6">
          <div className="space-y-2 md:space-y-3">
            <p className="font-sans text-[11px] font-semibold tracking-[0.12em] text-[var(--color-accent-primary)] uppercase">
              Edição de Hoje
            </p>
            <h1 className="font-serif text-4xl tracking-tight text-[var(--color-text-primary)] sm:text-5xl md:text-6xl">
              Seleção do Dia
            </h1>
            <p className="max-w-xl text-sm text-[var(--color-text-secondary)] md:text-[15px]">
              Uma curadoria renovada todos os dias.
            </p>
          </div>

          <Link
            href="/galeria"
            className="hidden items-center gap-2 self-start rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-5 py-3 text-sm text-[var(--color-accent-primary)] transition hover:border-[var(--color-accent-primary)] md:inline-flex md:self-auto"
          >
            Ver galeria →
          </Link>
        </section>

        {dailySelection.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-8 py-20 text-center">
            <p className="font-serif text-3xl text-[var(--color-text-primary)]">
              Em breve novas fotografias
            </p>
            <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
              O acervo está sendo preparado.
            </p>
          </div>
        ) : (
          <section className="columns-1 gap-6 space-y-10 sm:columns-2 md:space-y-7 lg:columns-3">
            {dailySelection.map((photo, idx) => {
              const aspectRatio =
                photo.width > 0 && photo.height > 0
                  ? `${photo.width} / ${photo.height}`
                  : "4 / 5";

              return (
                <PhotoFeedItem key={photo.id} className="break-inside-avoid">
                  <Link
                    href={`/foto/${photo.slug}?from=inicio`}
                    className="group block active:opacity-90"
                  >
                    <div
                      className="relative overflow-hidden rounded-lg border border-[var(--color-border-subtle)] transition duration-300 group-hover:border-[var(--color-accent-primary)] md:rounded"
                      style={{ aspectRatio }}
                    >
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
              );
            })}
          </section>
        )}
      </main>

      <footer className="border-t border-[var(--color-border-subtle)] pb-20 md:pb-0">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-2 px-6 py-7 text-xs text-[var(--color-text-muted)] sm:flex-row md:px-16">
          <span>© 2026 José Alencar</span>
          <span>Fotografia Autoral</span>
        </div>
      </footer>
    </div>
  );
}
