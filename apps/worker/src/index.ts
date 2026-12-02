import "dotenv/config";
import { Worker } from "bullmq";
import IORedis from "ioredis";
import { eq } from "drizzle-orm";
import { db, photos, getObjectBuffer } from "@portfolio/db";
import {
  PHOTO_PROCESSING_QUEUE,
  PhotoProcessingJobSchema,
} from "@portfolio/shared";
import { extractExif } from "./pipeline/exif.js";
import { analyzeImageVisuals } from "./pipeline/analysis.js";
import { generateAndUploadVariants } from "./pipeline/variants.js";
import { analyzeWithGemini } from "./pipeline/ai.js";

const redisUrl = process.env.REDIS_URL ?? "redis://localhost:6379";
const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });

const worker = new Worker(
  PHOTO_PROCESSING_QUEUE,
  async (job) => {
    const payload = PhotoProcessingJobSchema.parse(job.data);
    console.log(`[worker] Processing photo ${payload.photoId} (${payload.originalFilename})`);

    await db
      .update(photos)
      .set({ status: "PROCESSING", updatedAt: new Date() })
      .where(eq(photos.id, payload.photoId));

    const originalBuffer = await getObjectBuffer(payload.stagingKey);
    await job.updateProgress(20);

    const [exif, visuals, variants] = await Promise.all([
      extractExif(originalBuffer),
      analyzeImageVisuals(originalBuffer),
      generateAndUploadVariants(payload.photoId, originalBuffer),
    ]);
    await job.updateProgress(75);

    const ai = await analyzeWithGemini(variants.aiPreviewBuffer);
    await job.updateProgress(95);

    await db
      .update(photos)
      .set({
        status: "READY",
        width: variants.width,
        height: variants.height,
        fileSizeBytes: originalBuffer.byteLength,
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
      .where(eq(photos.id, payload.photoId));

    await job.updateProgress(100);
    console.log(
      `[worker] Photo ${payload.photoId} READY (L=${visuals.luminance}, dominant=${visuals.dominantHex})`
    );
  },
  { connection, concurrency: 2 }
);

worker.on("failed", async (job, err) => {
  console.error(`[worker] Job ${job?.id} failed:`, err);
  if (job?.data?.photoId) {
    await db
      .update(photos)
      .set({ status: "FAILED", updatedAt: new Date() })
      .where(eq(photos.id, job.data.photoId));
  }
});

console.log(`[worker] Listening on queue "${PHOTO_PROCESSING_QUEUE}"...`);
