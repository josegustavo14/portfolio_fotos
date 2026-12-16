import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FullscreenPhotoViewer } from "@/components/FullscreenPhotoViewer";
import { getAlbumAccessContextFromServerCookies } from "@/lib/album-access";
import { buildPhotoOgImage, getPhotoBySlugOrId } from "@/lib/photos";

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
      url: `/foto/${photo.slug}/tela-cheia`,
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

export default async function PhotoFullscreenPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await getAlbumAccessContextFromServerCookies();
  const photo = await getPhotoBySlugOrId(id, ctx);

  if (!photo) {
    notFound();
  }

  return <FullscreenPhotoViewer photo={photo} standalone />;
}
