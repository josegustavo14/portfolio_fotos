import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FullscreenPhotoViewer } from "@/components/FullscreenPhotoViewer";
import { getPhotoBySlugOrId } from "@/lib/photos";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const photo = await getPhotoBySlugOrId(id);
  if (!photo) return { title: "Fotografia — José Alencar" };
  return {
    title: `${photo.title} — José Alencar`,
    description: photo.aiCaption ?? `Fotografia autoral de José Alencar`,
    openGraph: {
      title: `${photo.title} — José Alencar`,
      images: photo.urls.webp1280 ? [photo.urls.webp1280] : undefined,
    },
  };
}

export default async function PhotoFullscreenPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const photo = await getPhotoBySlugOrId(id);

  if (!photo) {
    notFound();
  }

  return <FullscreenPhotoViewer photo={photo} standalone />;
}
