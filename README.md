# José Alencar — Portfólio Fotográfico

Portfólio fotográfico autoral em monorepo TypeScript com arquitetura **R$ 0/mês** em produção:
- **Web (`apps/web`):** Next.js App Router (Vercel Free Tier)
- **Storage:** Cloudflare R2 (zero taxa de egress para downloads Full-Res) — MinIO no dev local
- **Banco & Fila:** PostgreSQL + `pgvector` (Neon/Supabase Free Tier) usando fila nativa via `FOR UPDATE SKIP LOCKED` (sem Redis 24/7!)
- **Worker sob demanda (`apps/worker`):** roda localmente no seu Mac quando você subir lotes de fotos (`npm run worker:once` ou `npm run worker:watch`), aproveitando sua CPU local para `sharp`, EXIF/GPS strip, OKLCH, histograma RGB e Gemini API.

## Comandos Rápidos

```bash
cp .env.example .env
npm run infra:up      # Sobe Postgres (pgvector) + MinIO locais
npm install
npm run db:push       # Cria tabelas no PostgreSQL
npm run dev           # Roda web (localhost:3000) + worker em modo watch
```

### Em produção (processando lotes no seu Mac)
Com `.env` apontando para seu Postgres + Cloudflare R2 de produção:
```bash
npm run worker:once   # Processa todas as fotos com status QUEUED e encerra
# ou
npm run worker:watch  # Fica escutando enquanto você sobe fotos no /admin
```
