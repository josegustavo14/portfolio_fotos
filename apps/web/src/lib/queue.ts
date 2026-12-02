import { Queue } from "bullmq";
import IORedis from "ioredis";
import {
  PHOTO_PROCESSING_QUEUE,
  type PhotoProcessingJob,
} from "@portfolio/shared";

const globalForQueue = globalThis as unknown as {
  __photoQueue?: Queue<PhotoProcessingJob>;
};

export function getPhotoProcessingQueue(): Queue<PhotoProcessingJob> {
  if (!globalForQueue.__photoQueue) {
    const connection = new IORedis(
      process.env.REDIS_URL ?? "redis://localhost:6379",
      { maxRetriesPerRequest: null }
    );
    globalForQueue.__photoQueue = new Queue<PhotoProcessingJob>(
      PHOTO_PROCESSING_QUEUE,
      { connection }
    );
  }
  return globalForQueue.__photoQueue;
}
