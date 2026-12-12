import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlbumSlideshowViewer } from "@/components/AlbumSlideshowViewer";
import { buildPhotoOgImage, getAlbumBySlug } from "@/lib/photos";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await getAlbumBySlug(slug);
  if (!data) return { title: "Álbum — José Alencar" };

  const cover = data.album.coverPhoto ?? data.photos[0] ?? null;
  const ogImage = buildPhotoOgImage(cover, data.album.title);
  const title = `${data.album.title} (Tela Cheia) — José Alencar`;
  const description =
    data.album.description ??
    `Apresentação em tela cheia da série ${data.album.title} por José Alencar.`;

  return {
    title,
    description,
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
  searchParams: Promise<{ tempo?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const data = await getAlbumBySlug(slug);

  if (!data) {
    notFound();
  }

  const parsedQuery = query.tempo ? Number(query.tempo) : NaN;
  const intervalSec =
    Number.isFinite(parsedQuery) && parsedQuery >= 2 && parsedQuery <= 60
      ? Math.round(parsedQuery)
      : data.album.slideshowIntervalSec;

  return (
    <AlbumSlideshowViewer
      album={data.album}
      photos={data.photos}
      initialIntervalSec={intervalSec}
    />
  );
}
