import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/components/Header";
import { PhotoBackLink } from "@/components/PhotoBackLink";
import { PhotoDownloadButtons } from "@/components/PhotoDownloadButtons";
import { PhotoStageClient } from "@/components/PhotoStageClient";
import { RgbHistogram } from "@/components/RgbHistogram";
import { getAlbumAccessContextFromServerCookies } from "@/lib/album-access";
import {
  buildPhotoOgImage,
  formatBytes,
  formatPtDate,
  getPhotoBySlugOrId,
} from "@/lib/photos";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const ctx = await getAlbumAccessContextFromServerCookies();
  const photo = await getPhotoBySlugOrId(id, ctx);
  if (!photo) return { title: "Fotografia — José Alencar" };

  const ogImage = buildPhotoOgImage(photo);
  const title = `${photo.title} — José Alencar`;
  const description = photo.aiCaption ?? "Fotografia autoral de José Alencar";

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "article",
      url: `/foto/${photo.slug}`,
      images: ogImage ? [ogImage] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ogImage ? [ogImage.url] : undefined,
    },
  };
}

export default async function PhotoDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ album?: string; from?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const ctx = await getAlbumAccessContextFromServerCookies();
  const photo = await getPhotoBySlugOrId(id, ctx);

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

  const matchedAlbum = query.album
    ? photo.albums.find((a) => a.slug === query.album)
    : undefined;
  const primaryAlbum = matchedAlbum ?? photo.albums[0];

  let backHref = "/galeria";
  let backLabel = "← Voltar para Galeria";
  let preferExplicitTarget = false;

  if (matchedAlbum) {
    backHref = `/albuns/${matchedAlbum.slug}`;
    backLabel = `← Voltar para ${matchedAlbum.title}`;
    preferExplicitTarget = true;
  } else if (query.from === "inicio") {
    backHref = "/";
    backLabel = "← Voltar para Início";
    preferExplicitTarget = true;
  } else if (primaryAlbum) {
    backHref = `/albuns/${primaryAlbum.slug}`;
    backLabel = `← Voltar para ${primaryAlbum.title}`;
  }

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
            <PhotoBackLink
              fallbackHref={backHref}
              fallbackLabel={backLabel}
              preferExplicitTarget={preferExplicitTarget}
            />

            <PhotoStageClient photo={photo} />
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

            <PhotoDownloadButtons
              photoId={photo.id}
              width={photo.width}
              height={photo.height}
              sizeLabel={formatBytes(photo.fileSizeBytes)}
            />
          </aside>
        </div>
      </main>
    </div>
  );
}
