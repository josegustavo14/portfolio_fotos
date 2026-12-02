import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/components/Header";
import { PhotoImage } from "@/components/PhotoImage";
import { getAlbumBySlug } from "@/lib/photos";

export const dynamic = "force-dynamic";

export default async function AlbumDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getAlbumBySlug(slug);

  if (!data) {
    notFound();
  }

  const { album, photos } = data;

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas)]">
      <Header />

      <main className="mx-auto max-w-[1440px] space-y-10 px-6 py-12 md:px-16">
        <div className="space-y-4">
          <Link
            href="/albuns"
            className="inline-block text-sm text-[var(--color-text-secondary)] transition hover:text-[var(--color-text-primary)]"
          >
            ← Voltar para Álbuns
          </Link>

          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="space-y-2">
              <p className="font-mono text-xs text-[var(--color-accent-primary)] uppercase">
                Série · {album.photoCount}{" "}
                {album.photoCount === 1 ? "fotografia" : "fotografias"} ·{" "}
                {album.year}
              </p>
              <h1 className="font-serif text-5xl text-[var(--color-text-primary)]">
                {album.title}
              </h1>
              {album.description && (
                <p className="max-w-2xl text-[15px] text-[var(--color-text-secondary)]">
                  {album.description}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {album.palette.map((color, idx) => (
                <span
                  key={`${color}-${idx}`}
                  title={color}
                  className="h-5 w-8 rounded border border-[var(--color-border-subtle)]"
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>
        </div>

        {photos.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-8 py-16 text-center">
            <p className="text-sm text-[var(--color-text-secondary)]">
              Este álbum ainda não possui fotografias prontas vinculadas.
            </p>
          </div>
        ) : (
          <section className="columns-1 gap-6 space-y-7 sm:columns-2 lg:columns-3">
            {photos.map((photo, idx) => {
              const aspectRatio =
                photo.width > 0 && photo.height > 0
                  ? `${photo.width} / ${photo.height}`
                  : "4 / 5";

              return (
                <Link
                  key={photo.id}
                  href={`/foto/${photo.slug}`}
                  className="group block break-inside-avoid"
                >
                  <div
                    className="relative overflow-hidden rounded border border-[var(--color-border-subtle)] transition group-hover:border-[var(--color-accent-primary)]"
                    style={{ aspectRatio }}
                  >
                    <PhotoImage photo={photo} priority={idx < 3} />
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
              );
            })}
          </section>
        )}
      </main>
    </div>
  );
}
