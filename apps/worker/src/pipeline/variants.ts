import sharp from "sharp";
import { rgbaToThumbHash } from "thumbhash";
import { putBufferObject } from "@portfolio/db";

export interface GeneratedVariants {
  width: number;
  height: number;
  thumbhash: string;
  downloadFullKey: string;
  download4kKey: string;
  downloadWebKey: string;
  variants: {
    avif640: string;
    avif1280: string;
    avif2400: string;
    webp1280: string;
  };
  aiPreviewBuffer: Buffer;
}

/**
 * Generates all public delivery variants (AVIF/WebP + ThumbHash) and high-quality
 * GPS-stripped download files (Full-Res JPEG 98%, 4K, Web) into Cloudflare R2 / MinIO.
 */
export async function generateAndUploadVariants(
  photoId: string,
  originalBuffer: Buffer
): Promise<GeneratedVariants> {
  const base = sharp(originalBuffer).rotate();
  const meta = await base.metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;

  // 1. ThumbHash (<= 100x100 RGBA)
  const thumbRaw = await base
    .clone()
    .resize(100, 100, { fit: "inside" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const hashBytes = rgbaToThumbHash(
    thumbRaw.info.width,
    thumbRaw.info.height,
    thumbRaw.data
  );
  const thumbhash = Buffer.from(hashBytes).toString("base64");

  const isRawJpeg =
    originalBuffer.length >= 2 &&
    originalBuffer[0] === 0xff &&
    originalBuffer[1] === 0xd8;

  // 2. Preserve raw camera JPEG bytes untouched for Original download; generate resized 4K/Web + display variants
  const [fullBuf, fourKBuf, webBuf, avif640Buf, avif1280Buf, avif2400Buf, webp1280Buf] =
    await Promise.all([
      isRawJpeg
        ? Promise.resolve(originalBuffer)
        : base
            .clone()
            .keepIccProfile()
            .jpeg({ quality: 98, chromaSubsampling: "4:4:4", mozjpeg: true })
            .toBuffer(),
      base
        .clone()
        .keepIccProfile()
        .resize(3840, 3840, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 94, mozjpeg: true })
        .toBuffer(),
      base
        .clone()
        .keepIccProfile()
        .resize(1920, 1920, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 90, mozjpeg: true })
        .toBuffer(),
      base
        .clone()
        .resize(640, 640, { fit: "inside", withoutEnlargement: true })
        .avif({ quality: 68 })
        .toBuffer(),
      base
        .clone()
        .resize(1280, 1280, { fit: "inside", withoutEnlargement: true })
        .avif({ quality: 72 })
        .toBuffer(),
      base
        .clone()
        .resize(2400, 2400, { fit: "inside", withoutEnlargement: true })
        .avif({ quality: 76 })
        .toBuffer(),
      base
        .clone()
        .resize(1280, 1280, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer(),
    ]);

  const prefix = `public/photos/${photoId}`;
  const downloadFullKey = `downloads/${photoId}/original.jpg`;
  const download4kKey = `downloads/${photoId}/4k.jpg`;
  const downloadWebKey = `downloads/${photoId}/web.jpg`;

  const variants = {
    avif640: `${prefix}/640.avif`,
    avif1280: `${prefix}/1280.avif`,
    avif2400: `${prefix}/2400.avif`,
    webp1280: `${prefix}/1280.webp`,
  };

  await Promise.all([
    putBufferObject(downloadFullKey, fullBuf, "image/jpeg"),
    putBufferObject(download4kKey, fourKBuf, "image/jpeg"),
    putBufferObject(downloadWebKey, webBuf, "image/jpeg"),
    putBufferObject(variants.avif640, avif640Buf, "image/avif"),
    putBufferObject(variants.avif1280, avif1280Buf, "image/avif"),
    putBufferObject(variants.avif2400, avif2400Buf, "image/avif"),
    putBufferObject(variants.webp1280, webp1280Buf, "image/webp"),
  ]);

  return {
    width,
    height,
    thumbhash,
    downloadFullKey,
    download4kKey,
    downloadWebKey,
    variants,
    aiPreviewBuffer: webp1280Buf,
  };
}
