import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.js";

const connectionString =
  process.env.DATABASE_URL ??
  "postgresql://portfolio:portfolio_dev@localhost:5432/portfolio_fotos";

const globalForDb = globalThis as unknown as { __portfolioPool?: Pool };

export const pool =
  globalForDb.__portfolioPool ?? new Pool({ connectionString });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__portfolioPool = pool;
}

export const db = drizzle(pool, { schema });
