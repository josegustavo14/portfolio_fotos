import { Header } from "@/components/Header";
import { GalleryClient } from "@/components/GalleryClient";
import { getReadyPhotos } from "@/lib/photos";

export const dynamic = "force-dynamic";

export default async function GaleriaPage() {
  const photos = await getReadyPhotos();

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas)]">
      <Header />
      <GalleryClient initialPhotos={photos} />
    </div>
  );
}
