import Link from "next/link";
import { Header } from "@/components/Header";

const ALBUMS = [
  {
    slug: "noturnos-em-sao-paulo",
    title: "Noturnos em São Paulo",
    count: 24,
    year: "2026",
    description:
      "Reflexos de chuva, neon frio e silêncio urbano registrados após a meia-noite com 35mm.",
    gradient: ["#0A1222", "#1C365E", "#6B332E"],
    palette: ["#0A1222", "#1C365E", "#3A5A8C", "#8C4D3A", "#C8A26A"],
  },
  {
    slug: "nevoa-e-litoral",
    title: "Névoa & Litoral",
    count: 18,
    year: "2026",
    description:
      "Série em chave clara explorando horizontes difusos, salinas e manhãs nubladas na costa.",
    gradient: ["#E6EEF2", "#AFC4D1", "#698394"],
    palette: ["#F2F6F8", "#D3E0E8", "#A6BDC9", "#7591A3", "#496170"],
  },
  {
    slug: "arquitetura-silenciosa",
    title: "Arquitetura Silenciosa",
    count: 15,
    year: "2025",
    description:
      "Geometria brutalista, sombras duras do meio-dia e texturas de concreto e travertino.",
    gradient: ["#2B2926", "#6E685F", "#C9C0B3"],
    palette: ["#1E1D1B", "#4A4640", "#7D766D", "#B3AAA0", "#E3DDD5"],
  },
  {
    slug: "retratos-de-luz-natural",
    title: "Retratos de Luz Natural",
    count: 21,
    year: "2025",
    description:
      "Retratos intimistas sem flash, usando apenas luz de janela e contraluz dourada.",
    gradient: ["#1A120E", "#6E4026", "#D49E6E"],
    palette: ["#1A120E", "#4F2D1B", "#8C5432", "#C48A5A", "#E8C5A2"],
  },
];

export default function AlbunsPage() {
  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas)]">
      <Header />

      <main className="mx-auto max-w-[1440px] space-y-10 px-6 py-14 md:px-16">
        <div className="space-y-2.5">
          <p className="font-sans text-[11px] font-semibold tracking-[0.12em] text-[var(--color-accent-primary)] uppercase">
            Coleções Autorais
          </p>
          <h1 className="font-serif text-5xl text-[var(--color-text-primary)]">
            Álbuns &amp; Séries
          </h1>
          <p className="text-[15px] text-[var(--color-text-secondary)]">
            Narrativas fotográficas agrupadas por lugar, atmosfera e estudo de luz.
          </p>
        </div>

        <section className="grid grid-cols-1 gap-8 md:grid-cols-2">
          {ALBUMS.map((album) => (
            <Link
              key={album.slug}
              href="/galeria"
              className="group overflow-hidden rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] transition hover:border-[var(--color-accent-primary)]"
            >
              <div
                className="h-72 w-full"
                style={{
                  background: `linear-gradient(135deg, ${album.gradient[0]} 0%, ${album.gradient[1]} 55%, ${album.gradient[2]} 100%)`,
                }}
              />
              <div className="flex h-1.5 w-full">
                {album.palette.map((color) => (
                  <div
                    key={color}
                    className="h-full flex-1"
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
              <div className="space-y-2 p-6">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="font-serif text-3xl text-[var(--color-text-primary)]">
                    {album.title}
                  </h2>
                  <span className="font-mono text-xs text-[var(--color-accent-primary)]">
                    {album.count} FOTOS · {album.year}
                  </span>
                </div>
                <p className="text-sm text-[var(--color-text-secondary)]">
                  {album.description}
                </p>
              </div>
            </Link>
          ))}
        </section>
      </main>
    </div>
  );
}
