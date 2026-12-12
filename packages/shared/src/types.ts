import { z } from "zod";

export const PhotoStatusSchema = z.enum([
  "UPLOADING",
  "QUEUED",
  "PROCESSING",
  "READY",
  "ARCHIVED",
  "TRASHED",
  "FAILED",
]);
export type PhotoStatus = z.infer<typeof PhotoStatusSchema>;

export const ExifDataSchema = z.object({
  camera: z.string().nullable(),
  lens: z.string().nullable(),
  focalLengthMm: z.number().nullable(),
  aperture: z.string().nullable(),
  shutterSpeed: z.string().nullable(),
  iso: z.number().nullable(),
  takenAt: z.string().nullable(),
  colorSpace: z.string().nullable(),
});
export type ExifData = z.infer<typeof ExifDataSchema>;

export const ColorSwatchSchema = z.object({
  hex: z.string(),
  ratio: z.number().min(0).max(1),
  l: z.number().min(0).max(1),
  c: z.number().min(0),
  h: z.number().min(0).max(360),
});
export type ColorSwatch = z.infer<typeof ColorSwatchSchema>;

export const HistogramDataSchema = z.object({
  bins: z.number().int().positive(),
  r: z.array(z.number()),
  g: z.array(z.number()),
  b: z.array(z.number()),
  luma: z.array(z.number()),
});
export type HistogramData = z.infer<typeof HistogramDataSchema>;

export const DownloadVariantSchema = z.enum(["original", "4k", "web"]);
export type DownloadVariant = z.infer<typeof DownloadVariantSchema>;

export const PhotoProcessingJobSchema = z.object({
  photoId: z.string().uuid(),
  stagingKey: z.string().min(1),
  originalFilename: z.string().min(1),
});
export type PhotoProcessingJob = z.infer<typeof PhotoProcessingJobSchema>;

export const PHOTO_PROCESSING_QUEUE = "photo-processing";

export const LUMINANCE_THRESHOLDS = {
  darkMax: 0.5,
  lightMin: 0.5,
} as const;
