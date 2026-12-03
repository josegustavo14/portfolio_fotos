import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { Header } from "@/components/Header";
import { PhotoImage } from "@/components/PhotoImage";
import { RgbHistogram } from "@/components/RgbHistogram";
import {
  formatBytes,
  formatPtDate,
  getPhotoBySlugOrId,
} from "@/lib/photos";

export const dynamic = "force-dynamic";

export default async function PhotoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const photo = await getPhotoBySlugOrId(id);

  if (!photo) {
    notFound();
  }

  const exifCells = [
    { label: "CÂMERA", value: photo.exif?.camera ?? "—" },
    { label: "LENTE", value: photo.exif?.lens ?? "—" },
    { label: "ABERTURA", value: photo.exif?.aperture ?? "—" },
    { label: "OBTURADOR", value: photo.exif?.shutterSpeed ?? "—" },
    { label: "ISO", value: photo.exif?.iso ? String(photo.exif.iso) : "—" },
    {
      label: "FOCAL",
      value: photo.exif?.focalLengthMm ? `${photo.exif.focalLengthMm}mm` : "—",
    },
  ];

  const primaryAlbum = photo.albums[0];
  const dateLabel = formatPtDate(photo.exif?.takenAt ?? photo.createdAt);
  const paletteHexes =
    photo.palette.length > 0
      ? photo.palette.map((s) => s.hex).slice(0, 5)
      : [photo.dominantHex];

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas)]">
      <Header />

      <main className="mx-auto max-w-[1440px] px-4 pt-6 pb-28 sm:px-6 md:px-16 md:py-10">
        <div className="animate-mobile-enter grid grid-cols-1 gap-6 lg:grid-cols-[1fr_432px] lg:gap-10">
          <div className="space-y-3 md:space-y-4">
            <Link
              href="/galeria"
              className="inline-block text-sm text-[var(--color-text-secondary)] transition hover:text-[var(--color-text-primary)]"
            >
              ← Voltar para Galeria
            </Link>

            <div className="relative overflow-hidden rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]">
              <div
                className="w-full"
                style={{
                  aspectRatio:
                    photo.width > 0 && photo.height > 0
                      ? `${photo.width} / ${photo.height}`
                      : "3 / 2",
                  maxHeight: "74vh",
                }}
              >
                <PhotoImage
                  photo={photo}
                  sizes="(max-width: 1024px) 100vw, 65vw"
                  priority
                  objectFit="contain"
                />
              </div>

              <div className="absolute bottom-3 left-3 rounded-full border border-[var(--color-border-subtle)] bg-black/75 px-3 py-1.5 font-mono text-[11px] text-zinc-300 backdrop-blur-sm md:bottom-4 md:left-4 md:px-4 md:py-2 md:text-xs">
                {photo.width} × {photo.height} px ·{" "}
                {photo.exif?.colorSpace ?? "sRGB"}
              </div>
            </div>
          </div>

          <aside className="space-y-6 self-start rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-5 md:p-6">
            <div className="space-y-2.5">
              <p className="font-sans text-[11px] font-semibold tracking-[0.1em] text-[var(--color-accent-primary)] uppercase">
                {primaryAlbum ? (
                  <Link
                    href={`/albuns/${primaryAlbum.slug}`}
                    className="hover:underline"
                  >
                    {primaryAlbum.title}
                  </Link>
                ) : (
                  "Acervo Autoral"
                )}
                {dateLabel ? ` · ${dateLabel}` : ""}
              </p>
              <h1 className="font-serif text-4xl text-[var(--color-text-primary)]">
                {photo.title}
              </h1>
              {photo.aiCaption && (
                <p className="text-sm text-[var(--color-text-secondary)]">
                  {photo.aiCaption}
                </p>
              )}
              {photo.aiTags.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {photo.aiTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-2.5 py-1 font-mono text-xs text-[var(--color-text-secondary)]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <h2 className="text-[11px] font-semibold tracking-[0.08em] text-[var(--color-text-muted)] uppercase">
                Metadados EXIF
              </h2>
              <div className="grid grid-cols-2 gap-2.5">
                {exifCells.map((cell) => (
                  <div
                    key={cell.label}
                    className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-3 py-2.5"
                  >
                    <p className="text-[10px] font-semibold tracking-[0.08em] text-[var(--color-text-muted)] uppercase">
                      {cell.label}
                    </p>
                    <p className="mt-1 truncate font-mono text-sm font-medium text-[var(--color-text-primary)]">
                      {cell.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {photo.histogram && (
              <RgbHistogram
                data={photo.histogram}
                luminance={photo.luminance}
              />
            )}

            <div className="grid grid-cols-5 gap-2">
              {paletteHexes.map((hex) => (
                <div key={hex} className="space-y-1 text-center">
                  <div
                    className="h-7 w-full rounded border border-[var(--color-border-subtle)]"
                    style={{ backgroundColor: hex }}
                  />
                  <span className="block font-mono text-[10px] text-[var(--color-text-muted)]">
                    {hex}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] p-4">
              <p className="text-[11px] font-semibold tracking-[0.08em] text-[var(--color-accent-primary)] uppercase">
                Download em Alta Qualidade
              </p>
              <a
                href={`/api/photos/${photo.id}/download?variant=original`}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-accent-primary)] px-4 py-3 text-sm font-semibold text-black transition hover:opacity-90"
              >
                <Download className="h-4 w-4" />
                <span>Baixar Original Full-Res</span>
              </a>
              <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
                {photo.width} × {photo.height} px · JPEG ·{" "}
                {formatBytes(photo.fileSizeBytes)}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={`/api/photos/${photo.id}/download?variant=4k`}
                  className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-2 text-center text-xs text-[var(--color-text-primary)] transition hover:border-[var(--color-accent-primary)]"
                >
                  Wallpaper 4K
                </a>
                <a
                  href={`/api/photos/${photo.id}/download?variant=web`}
                  className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 py-2 text-center text-xs text-[var(--color-text-primary)] transition hover:border-[var(--color-accent-primary)]"
                >
                  Web (1920px)
                </a>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
