# José Alencar — Portfólio Fotográfico

Portfólio fotográfico autoral construído em monorepo TypeScript (`Next.js App Router` + `Worker Node/sharp/Gemini` + `PostgreSQL/pgvector` + `Cloudflare R2 / MinIO` + `Redis/BullMQ`).

## Estrutura do Monorepo

- `apps/web` — Aplicação web Next.js (Home de curadoria diária, Galeria inteligente Dark/Light + Grade de Cores + Busca Semântica, Álbuns, Detalhes da Foto com EXIF/Histograma RGB/Download e `/admin` privado).
- `apps/worker` — Worker assíncrono BullMQ para extração EXIF, remoção de GPS, variantes `AVIF`/`WebP`/`4K`/`Web`, ThumbHash, análise de luminância/cor OKLCH, histograma RGB e auto-tagging + embeddings com Gemini API.
- `packages/db` — Schema Drizzle ORM (`pgvector`), cliente PostgreSQL e cliente S3/Cloudflare R2 (Multipart Presigned URLs).
- `packages/shared` — Contratos Zod, tipos compartilhados, utilitários de cor/luminância OKLCH e *daily seeded shuffle*.

## Subindo o Ambiente Local

```bash
cp .env.example .env
npm run infra:up      # Sobe Postgres (pgvector), Redis e MinIO (R2 local)
npm install
npm run db:push       # Cria tabelas no PostgreSQL
npm run dev           # Roda web + worker via Turborepo
```
