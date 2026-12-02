import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { Header } from "@/components/Header";
import { RgbHistogram } from "@/components/RgbHistogram";
import { DEMO_PHOTOS } from "@/lib/demo-photos";

export default async function PhotoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const photo = DEMO_PHOTOS.find((p) => p.id === id);

  if (!photo) {
    notFound();
  }

  const exifCells = [
    { label: "CÂMERA", value: photo.exif.camera ?? "—" },
    { label: "LENTE", value: photo.exif.lens ?? "—" },
    { label: "ABERTURA", value: photo.exif.aperture ?? "—" },
    { label: "OBTURADOR", value: photo.exif.shutterSpeed ?? "—" },
    { label: "ISO", value: photo.exif.iso ? String(photo.exif.iso) : "—" },
    {
      label: "FOCAL",
      value: photo.exif.focalLengthMm ? `${photo.exif.focalLengthMm}mm` : "—",
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas)]">
      <Header />

      <main className="mx-auto max-w-[1440px] px-6 py-10 md:px-16">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_432px]">
          <div className="space-y-4">
            <Link
              href="/galeria"
              className="inline-block text-sm text-[var(--color-text-secondary)] transition hover:text-[var(--color-text-primary)]"
            >
              ← Voltar para Galeria
            </Link>

            <div
              className="relative flex aspect-[4/3] w-full items-end rounded-lg border border-[var(--color-border-subtle)] p-5 lg:min-h-[680px]"
              style={{
                background: `linear-gradient(135deg, ${photo.gradient[0]} 0%, ${photo.gradient[1]} 55%, ${photo.gradient[2]} 100%)`,
              }}
            >
              <div className="rounded-full border border-[var(--color-border-subtle)] bg-black/75 px-4 py-2 font-mono text-xs text-zinc-300 backdrop-blur-sm">
                6000 × 4000 px · 3:2 · {photo.exif.colorSpace ?? "sRGB"}
              </div>
            </div>
          </div>

          <aside className="space-y-6 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-6">
            <div className="space-y-2.5">
              <p className="font-sans text-[11px] font-semibold tracking-[0.1em] text-[var(--color-accent-primary)] uppercase">
                {photo.album} · {photo.dateLabel}
              </p>
              <h1 className="font-serif text-4xl text-[var(--color-text-primary)]">
                {photo.title}
              </h1>
              <p className="text-sm text-[var(--color-text-secondary)]">
                {photo.caption}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {photo.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] px-2.5 py-1 font-mono text-xs text-[var(--color-text-secondary)]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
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
                    <p className="mt-1 font-mono text-sm font-medium text-[var(--color-text-primary)]">
                      {cell.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <RgbHistogram data={photo.histogram} luminance={photo.luminance} />

            <div className="grid grid-cols-5 gap-2">
              {photo.palette.map((hex) => (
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
                6000 × 4000 px · JPEG 100% · 18.4 MB · Sem GPS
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
