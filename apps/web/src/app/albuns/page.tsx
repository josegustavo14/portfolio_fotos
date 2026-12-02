import Link from "next/link";
import { Header } from "@/components/Header";
import { PhotoImage } from "@/components/PhotoImage";
import { getAlbumsWithStats } from "@/lib/photos";

export const dynamic = "force-dynamic";

export default async function AlbunsPage() {
  const albums = await getAlbumsWithStats();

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

        {albums.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-8 py-20 text-center">
            <p className="font-serif text-3xl text-[var(--color-text-primary)]">
              Nenhum álbum criado ainda
            </p>
            <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
              Crie séries e vincule suas fotografias na aba Álbuns do painel{" "}
              <Link
                href="/admin"
                className="text-[var(--color-accent-primary)] underline"
              >
                /admin
              </Link>
              .
            </p>
          </div>
        ) : (
          <section className="grid grid-cols-1 gap-8 md:grid-cols-2">
            {albums.map((album) => (
              <Link
                key={album.id}
                href={`/albuns/${album.slug}`}
                className="group overflow-hidden rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] transition hover:border-[var(--color-accent-primary)]"
              >
                <div className="h-72 w-full bg-[var(--color-bg-elevated)]">
                  {album.coverPhoto ? (
                    <PhotoImage photo={album.coverPhoto} />
                  ) : (
                    <div
                      className="h-full w-full"
                      style={{
                        background: `linear-gradient(135deg, ${album.palette[0] ?? "#121214"}, ${album.palette[album.palette.length - 1] ?? "#27272C"})`,
                      }}
                    />
                  )}
                </div>
                <div className="flex h-1.5 w-full">
                  {album.palette.map((color, idx) => (
                    <div
                      key={`${color}-${idx}`}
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
                    <span className="shrink-0 font-mono text-xs text-[var(--color-accent-primary)]">
                      {album.photoCount}{" "}
                      {album.photoCount === 1 ? "FOTO" : "FOTOS"} · {album.year}
                    </span>
                  </div>
                  {album.description && (
                    <p className="text-sm text-[var(--color-text-secondary)]">
                      {album.description}
                    </p>
                  )}
                </div>
              </Link>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
