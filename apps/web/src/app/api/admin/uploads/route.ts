import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  photos,
  createMultipartUpload,
  getMultipartPartUrl,
  completeMultipartUpload,
  getPresignedPutUrl,
} from "@portfolio/db";
import {
  ColorSwatchSchema,
  ExifDataSchema,
  HistogramDataSchema,
} from "@portfolio/shared";
import { isAdminOrCameraSyncRequest } from "@/lib/camera-sync-auth";

const PART_SIZE = 5 * 1024 * 1024; // 5 MB S3/R2 minimum multipart size

const PrepareBrowserSchema = z.object({
  action: z.literal("prepare-browser"),
  filename: z.string().min(1),
  fileSize: z.number().int().positive(),
  contentHash: z.string().length(64),
  perceptualHash: z.string().length(16).optional(),
});

const PublishBrowserSchema = z.object({
  action: z.literal("publish-browser"),
  photoId: z.string().uuid(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  fileSizeBytes: z.number().int().positive(),
  contentHash: z.string().length(64),
  perceptualHash: z.string().length(16).optional(),
  thumbhash: z.string().min(1),
  exif: ExifDataSchema,
  luminance: z.number().min(0).max(1),
  dominantHue: z.number().min(0).max(360),
  dominantHex: z.string().min(4),
  palette: z.array(ColorSwatchSchema),
  histogram: HistogramDataSchema,
  keys: z.object({
    downloadFullKey: z.string().min(1),
    download4kKey: z.string().min(1),
    downloadWebKey: z.string().min(1),
    webp640: z.string().min(1),
    webp960: z.string().min(1),
    webp1280: z.string().min(1),
    webp2400: z.string().min(1),
  }),
});

const InitSchema = z.object({
  action: z.literal("init"),
  filename: z.string().min(1),
  contentType: z.string().min(1),
  fileSize: z.number().int().positive(),
});

const CompleteSchema = z.object({
  action: z.literal("complete"),
  photoId: z.string().uuid(),
  uploadId: z.string().min(1),
  key: z.string().min(1),
  filename: z.string().min(1),
  parts: z.array(
    z.object({
      PartNumber: z.number().int().positive(),
      ETag: z.string().min(1),
    })
  ),
});

const RequestSchema = z.discriminatedUnion("action", [
  PrepareBrowserSchema,
  PublishBrowserSchema,
  InitSchema,
  CompleteSchema,
]);

function makeSlug(filename: string): string {
  const safeBase = filename
    .replace(/\.[^.]+$/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${safeBase || "foto"}-${Date.now().toString(36)}`;
}

export async function POST(req: Request) {
  if (!(await isAdminOrCameraSyncRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = RequestSchema.parse(await req.json());

    // === Browser-native instant pipeline with SHA-256 dedup & content-addressed R2 keys ===
    if (body.action === "prepare-browser") {
      // Enforce exact deduplication before creating a record or uploading to R2
      const [duplicate] = await db
        .select({
          id: photos.id,
          slug: photos.slug,
          title: photos.title,
          status: photos.status,
        })
        .from(photos)
        .where(eq(photos.contentHash, body.contentHash))
        .limit(1);

      let photoId: string;

      if (duplicate) {
        if (
          duplicate.status === "READY" ||
          duplicate.status === "ARCHIVED" ||
          duplicate.status === "TRASHED"
        ) {
          const suffix =
            duplicate.status === "ARCHIVED"
              ? " (arquivada)"
              : duplicate.status === "TRASHED"
                ? " (na Lixeira — restaure ou esvazie a Lixeira)"
                : "";
          return NextResponse.json(
            {
              error: `Imagem duplicada: já existe no acervo como "${duplicate.title}"${suffix}`,
              duplicate,
            },
            { status: 409 }
          );
        }

        // Reuse incomplete/failed upload row so a retry succeeds cleanly
        await db
          .update(photos)
          .set({
            status: "UPLOADING",
            fileSizeBytes: body.fileSize,
            perceptualHash: body.perceptualHash ?? null,
            updatedAt: new Date(),
          })
          .where(eq(photos.id, duplicate.id));
        photoId = duplicate.id;
      } else {
        const slug = makeSlug(body.filename);
        const [inserted] = await db
          .insert(photos)
          .values({
            slug,
            title: body.filename.replace(/\.[^.]+$/, ""),
            originalFilename: body.filename,
            contentHash: body.contentHash,
            perceptualHash: body.perceptualHash ?? null,
            status: "UPLOADING",
            fileSizeBytes: body.fileSize,
          })
          .returning({ id: photos.id });

        if (!inserted) {
          return NextResponse.json(
            { error: "Failed to create photo record" },
            { status: 500 }
          );
        }
        photoId = inserted.id;
      }

      // Content-addressed immutable keys using the first 16 chars of SHA-256
      const cas = body.contentHash.slice(0, 16);
      const keys = {
        downloadFullKey: `downloads/${cas}/original.jpg`,
        download4kKey: `downloads/${cas}/4k.jpg`,
        downloadWebKey: `downloads/${cas}/web.jpg`,
        webp640: `public/photos/${cas}/640.webp`,
        webp960: `public/photos/${cas}/960.webp`,
        webp1280: `public/photos/${cas}/1280.webp`,
        webp2400: `public/photos/${cas}/2400.webp`,
      };

      const [
        originalUrl,
        download4kUrl,
        downloadWebUrl,
        webp640Url,
        webp960Url,
        webp1280Url,
        webp2400Url,
      ] = await Promise.all([
        getPresignedPutUrl(keys.downloadFullKey, "image/jpeg"),
        getPresignedPutUrl(keys.download4kKey, "image/jpeg"),
        getPresignedPutUrl(keys.downloadWebKey, "image/jpeg"),
        getPresignedPutUrl(keys.webp640, "image/webp"),
        getPresignedPutUrl(keys.webp960, "image/webp"),
        getPresignedPutUrl(keys.webp1280, "image/webp"),
        getPresignedPutUrl(keys.webp2400, "image/webp"),
      ]);

      return NextResponse.json({
        photoId,
        keys,
        uploadUrls: {
          original: originalUrl,
          download4k: download4kUrl,
          downloadWeb: downloadWebUrl,
          webp640: webp640Url,
          webp960: webp960Url,
          webp1280: webp1280Url,
          webp2400: webp2400Url,
        },
      });
    }

    if (body.action === "publish-browser") {
      await db
        .update(photos)
        .set({
          status: "ARCHIVED",
          width: body.width,
          height: body.height,
          fileSizeBytes: body.fileSizeBytes,
          contentHash: body.contentHash,
          perceptualHash: body.perceptualHash ?? null,
          thumbhash: body.thumbhash,
          exif: body.exif,
          luminance: body.luminance,
          dominantHue: body.dominantHue,
          dominantHex: body.dominantHex,
          palette: body.palette,
          histogram: body.histogram,
          r2DownloadFullKey: body.keys.downloadFullKey,
          r2Download4kKey: body.keys.download4kKey,
          r2DownloadWebKey: body.keys.downloadWebKey,
          r2Variants: {
            webp640: body.keys.webp640,
            webp960: body.keys.webp960,
            webp1280: body.keys.webp1280,
            webp2400: body.keys.webp2400,
          },
          updatedAt: new Date(),
        })
        .where(eq(photos.id, body.photoId));

      return NextResponse.json({
        ok: true,
        photoId: body.photoId,
        status: "ARCHIVED",
      });
    }

    // === Optional multipart staging + worker queue path ===
    if (body.action === "init") {
      const slug = makeSlug(body.filename);
      const [inserted] = await db
        .insert(photos)
        .values({
          slug,
          title: body.filename.replace(/\.[^.]+$/, ""),
          originalFilename: body.filename,
          status: "UPLOADING",
          fileSizeBytes: body.fileSize,
        })
        .returning({ id: photos.id });

      if (!inserted) {
        return NextResponse.json(
          { error: "Failed to create photo record" },
          { status: 500 }
        );
      }

      const key = `staging/${inserted.id}/${body.filename}`;
      const { uploadId } = await createMultipartUpload(key, body.contentType);
      const partCount = Math.max(1, Math.ceil(body.fileSize / PART_SIZE));

      const parts = await Promise.all(
        Array.from({ length: partCount }, async (_, idx) => ({
          partNumber: idx + 1,
          url: await getMultipartPartUrl(key, uploadId, idx + 1),
        }))
      );

      return NextResponse.json({
        photoId: inserted.id,
        uploadId,
        key,
        partSize: PART_SIZE,
        parts,
      });
    }

    await completeMultipartUpload(body.key, body.uploadId, body.parts);

    await db
      .update(photos)
      .set({
        status: "QUEUED",
        r2StagingKey: body.key,
        originalFilename: body.filename,
        updatedAt: new Date(),
      })
      .where(eq(photos.id, body.photoId));

    return NextResponse.json({
      ok: true,
      photoId: body.photoId,
      status: "QUEUED",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid request";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
