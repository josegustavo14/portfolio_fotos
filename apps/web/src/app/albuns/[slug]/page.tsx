import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { AlbumDownloadButton } from "@/components/AlbumDownloadButton";
import { AlbumFullscreenActions } from "@/components/AlbumFullscreenActions";
import {
  AlbumPasswordGate,
  AlbumShareTokenSync,
} from "@/components/AlbumPasswordGate";
import { AlbumViewTracker } from "@/components/AnalyticsTracker";
import { Header } from "@/components/Header";
import { PhotoFeedItem } from "@/components/PhotoFeedItem";
import { PhotoImage } from "@/components/PhotoImage";
import {
  getAlbumAccessContextFromServerCookies,
  hasAlbumAccess,
} from "@/lib/album-access";
import { buildPhotoOgImage, getAlbumBySlug } from "@/lib/photos";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ chave?: string }>;
}): Promise<Metadata> {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const data = await getAlbumBySlug(slug);
  if (!data) return { title: "Álbum — José Alencar" };

  const { album, photos, accessMeta } = data;
  const ctx = await getAlbumAccessContextFromServerCookies();
  const authorized = hasAlbumAccess(accessMeta, ctx, query.chave);

  if (accessMeta.isPrivate && !authorized) {
    return {
      title: `${album.title} (Álbum Privado) — José Alencar`,
      description: "Álbum fotográfico privado protegido por senha.",
      robots: { index: false, follow: false },
    };
  }

  const cover = album.coverPhoto ?? photos[0] ?? null;
  const ogImage = buildPhotoOgImage(cover, album.title);
  const title = `${album.title} — José Alencar`;
  const countLabel = `${album.photoCount} ${
    album.photoCount === 1 ? "fotografia" : "fotografias"
  }`;
  const description =
    album.description ??
    `Álbum fotográfico "${album.title}" (${countLabel}) por José Alencar.`;

  return {
    title,
    description,
    robots: accessMeta.isPrivate ? { index: false, follow: false } : undefined,
    openGraph: {
      title,
      description,
      type: "website",
      url: `/albuns/${album.slug}`,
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

export default async function AlbumDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ chave?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const data = await getAlbumBySlug(slug);

  if (!data) {
    notFound();
  }

  const { album, photos, accessMeta } = data;
  const ctx = await getAlbumAccessContextFromServerCookies();
  const authorized = hasAlbumAccess(accessMeta, ctx, query.chave);

  if (!authorized) {
    return (
      <div className="min-h-screen bg-[var(--color-bg-canvas)]">
        <Header />
        <AlbumPasswordGate
          slug={album.slug}
          title={album.title}
          hasPassword={accessMeta.hasPassword}
          invalidToken={Boolean(query.chave)}
        />
      </div>
    );
  }

  const unlockedByQueryToken = Boolean(
    accessMeta.isPrivate &&
      query.chave &&
      accessMeta.shareToken &&
      query.chave.trim() === accessMeta.shareToken
  );

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas)]">
      {unlockedByQueryToken && query.chave && (
        <AlbumShareTokenSync slug={album.slug} shareToken={query.chave.trim()} />
      )}
      <AlbumViewTracker
        albumId={album.id}
        slug={album.slug}
        title={album.title}
      />
      <Header />

      <main className="mx-auto max-w-[1440px] space-y-8 px-4 pt-8 pb-28 sm:px-6 md:space-y-10 md:px-16 md:py-12">
        <div className="animate-mobile-enter space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href="/albuns"
              className="inline-block text-sm text-[var(--color-text-secondary)] transition hover:text-[var(--color-text-primary)]"
            >
              ← Voltar para Álbuns
            </Link>
            {album.isPrivate && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-accent-primary)]/40 bg-[var(--color-accent-primary)]/10 px-3 py-1 font-mono text-[11px] text-[var(--color-accent-primary)]">
                <Lock className="h-3 w-3" />
                <span>Álbum Privado</span>
              </span>
            )}
          </div>

          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div className="space-y-2">
              <p className="font-mono text-xs text-[var(--color-accent-primary)] uppercase">
                Série · {album.photoCount}{" "}
                {album.photoCount === 1 ? "fotografia" : "fotografias"} ·{" "}
                {album.year}
              </p>
              <h1 className="font-serif text-4xl text-[var(--color-text-primary)] md:text-5xl">
                {album.title}
              </h1>
              {album.description && (
                <p className="max-w-2xl text-sm text-[var(--color-text-secondary)] md:text-[15px]">
                  {album.description}
                </p>
              )}
            </div>

            <div className="flex w-full flex-col items-stretch gap-3 md:w-auto md:items-end md:gap-3">
              <AlbumFullscreenActions
                slug={album.slug}
                intervalSec={album.slideshowIntervalSec}
                photoCount={photos.length}
              />
              <AlbumDownloadButton
                slug={album.slug}
                photoCount={photos.length}
              />
              <div className="flex items-center gap-1.5">
                {album.palette.map((color, idx) => (
                  <span
                    key={`${color}-${idx}`}
                    title={color}
                    className="h-4 w-7 rounded border border-[var(--color-border-subtle)]"
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {photos.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-8 py-16 text-center">
            <p className="text-sm text-[var(--color-text-secondary)]">
              Este álbum ainda não possui fotografias vinculadas.
            </p>
          </div>
        ) : (
          <section className="columns-1 gap-6 space-y-10 sm:columns-2 md:space-y-7 lg:columns-3">
            {photos.map((photo, idx) => {
              const aspectRatio =
                photo.width > 0 && photo.height > 0
                  ? `${photo.width} / ${photo.height}`
                  : "4 / 5";

              return (
                <PhotoFeedItem key={photo.id} className="break-inside-avoid">
                  <Link
                    href={`/foto/${photo.slug}?album=${encodeURIComponent(album.slug)}`}
                    className="group block active:opacity-90"
                  >
                    <div
                      className="relative overflow-hidden rounded-lg border border-[var(--color-border-subtle)] transition group-hover:border-[var(--color-accent-primary)] md:rounded"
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
    </div>
  );
}
