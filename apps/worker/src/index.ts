import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

// Load monorepo root .env when running via `npm --workspace=@portfolio/worker`
dotenv.config({
  path: resolve(dirname(fileURLToPath(import.meta.url)), "../../../.env"),
});
dotenv.config();

import { eq } from "drizzle-orm";
import { db, pool, photos, getObjectBuffer } from "@portfolio/db";
import { extractExif } from "./pipeline/exif.js";
import { analyzeImageVisuals } from "./pipeline/analysis.js";
import { generateAndUploadVariants } from "./pipeline/variants.js";
import { analyzeWithGemini } from "./pipeline/ai.js";

const ONCE_MODE = process.argv.includes("--once");
const POLL_INTERVAL_MS = 3000;

interface ClaimedJob {
  id: string;
  r2_staging_key: string;
  original_filename: string | null;
}

/**
 * Atomically claims the next QUEUED photo using PostgreSQL FOR UPDATE SKIP LOCKED.
 * Zero Redis required — runs on-demand on your Mac against local or cloud Postgres + R2.
 */
async function claimNextQueuedPhoto(): Promise<ClaimedJob | null> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const res = await client.query<ClaimedJob>(
      `
      SELECT id, r2_staging_key, original_filename
      FROM photos
      WHERE status = 'QUEUED' AND r2_staging_key IS NOT NULL
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
      `
    );

    const job = res.rows[0];
    if (!job) {
      await client.query("COMMIT");
      return null;
    }

    await client.query(
      `UPDATE photos SET status = 'PROCESSING', updated_at = NOW() WHERE id = $1`,
      [job.id]
    );
    await client.query("COMMIT");
    return job;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

async function processPhoto(job: ClaimedJob) {
  const label = job.original_filename ?? job.id;
  console.log(`[worker] Processing ${label} (${job.id})...`);

  try {
    const originalBuffer = await getObjectBuffer(job.r2_staging_key);

    const [exif, visuals, variants] = await Promise.all([
      extractExif(originalBuffer),
      analyzeImageVisuals(originalBuffer),
      generateAndUploadVariants(job.id, originalBuffer),
    ]);

    const ai = await analyzeWithGemini(variants.aiPreviewBuffer);

    await db
      .update(photos)
      .set({
        status: "ARCHIVED",
        width: variants.width,
        height: variants.height,
        fileSizeBytes: originalBuffer.byteLength,
        contentHash: visuals.contentHash,
        perceptualHash: visuals.perceptualHash,
        thumbhash: variants.thumbhash,
        exif,
        luminance: visuals.luminance,
        dominantHue: visuals.dominantHue,
        dominantHex: visuals.dominantHex,
        palette: visuals.palette,
        histogram: visuals.histogram,
        aiCaption: ai.caption,
        aiTags: ai.tags,
        embedding: ai.embedding,
        r2DownloadFullKey: variants.downloadFullKey,
        r2Download4kKey: variants.download4kKey,
        r2DownloadWebKey: variants.downloadWebKey,
        r2Variants: variants.variants,
        updatedAt: new Date(),
      })
      .where(eq(photos.id, job.id));

    console.log(
      `[worker] ✓ READY ${label} — ${variants.width}x${variants.height}, L=${visuals.luminance}, dominant=${visuals.dominantHex}`
    );
  } catch (err) {
    console.error(`[worker] ✕ FAILED ${label}:`, err);
    await db
      .update(photos)
      .set({ status: "FAILED", updatedAt: new Date() })
      .where(eq(photos.id, job.id));
  }
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  console.log(
    `[worker] Started in ${ONCE_MODE ? "ONCE (batch drain)" : "WATCH"} mode — Postgres-backed queue (zero Redis).`
  );

  let processedCount = 0;

  while (true) {
    const job = await claimNextQueuedPhoto();
    if (job) {
      await processPhoto(job);
      processedCount++;
      continue;
    }

    if (ONCE_MODE) {
      console.log(
        `[worker] Queue empty. Processed ${processedCount} photo(s). Exiting cleanly.`
      );
      await pool.end();
      process.exit(0);
    }

    await sleep(POLL_INTERVAL_MS);
  }
}

main().catch(async (err) => {
  console.error("[worker] Fatal error:", err);
  await pool.end();
  process.exit(1);
});
