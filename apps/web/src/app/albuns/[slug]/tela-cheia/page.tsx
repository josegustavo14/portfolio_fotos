import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlbumSlideshowViewer } from "@/components/AlbumSlideshowViewer";
import {
  AlbumPasswordGate,
  AlbumShareTokenSync,
} from "@/components/AlbumPasswordGate";
import { Header } from "@/components/Header";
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

  const ctx = await getAlbumAccessContextFromServerCookies();
  const authorized = hasAlbumAccess(data.accessMeta, ctx, query.chave);

  if (data.accessMeta.isPrivate && !authorized) {
    return {
      title: `${data.album.title} (Álbum Privado) — José Alencar`,
      description: "Álbum fotográfico privado protegido por senha.",
      robots: { index: false, follow: false },
    };
  }

  const cover = data.album.coverPhoto ?? data.photos[0] ?? null;
  const ogImage = buildPhotoOgImage(cover, data.album.title);
  const title = `${data.album.title} (Tela Cheia) — José Alencar`;
  const description =
    data.album.description ??
    `Apresentação em tela cheia da série ${data.album.title} por José Alencar.`;

  return {
    title,
    description,
    robots: data.accessMeta.isPrivate
      ? { index: false, follow: false }
      : undefined,
    openGraph: {
      title,
      description,
      type: "website",
      url: `/albuns/${data.album.slug}/tela-cheia`,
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

export default async function AlbumFullscreenPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tempo?: string; chave?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const data = await getAlbumBySlug(slug);

  if (!data) {
    notFound();
  }

  const ctx = await getAlbumAccessContextFromServerCookies();
  const authorized = hasAlbumAccess(data.accessMeta, ctx, query.chave);

  if (!authorized) {
    return (
      <div className="min-h-screen bg-[var(--color-bg-canvas)]">
        <Header />
        <AlbumPasswordGate
          slug={data.album.slug}
          title={data.album.title}
          hasPassword={data.accessMeta.hasPassword}
          invalidToken={Boolean(query.chave)}
        />
      </div>
    );
  }

  const unlockedByQueryToken = Boolean(
    data.accessMeta.isPrivate &&
      query.chave &&
      data.accessMeta.shareToken &&
      query.chave.trim() === data.accessMeta.shareToken
  );

  const parsedQuery = query.tempo ? Number(query.tempo) : NaN;
  const intervalSec =
    Number.isFinite(parsedQuery) && parsedQuery >= 2 && parsedQuery <= 60
      ? Math.round(parsedQuery)
      : data.album.slideshowIntervalSec;

  return (
    <>
      {unlockedByQueryToken && query.chave && (
        <AlbumShareTokenSync
          slug={data.album.slug}
          shareToken={query.chave.trim()}
        />
      )}
      <AlbumSlideshowViewer
        album={data.album}
        photos={data.photos}
        initialIntervalSec={intervalSec}
      />
    </>
  );
}
