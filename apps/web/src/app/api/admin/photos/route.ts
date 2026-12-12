import { NextResponse } from "next/server";
import { desc, eq, inArray, sql } from "drizzle-orm";
import {
  albums,
  albumPhotos,
  analyticsEvents,
  db,
  getPublicAssetUrl,
  photos,
} from "@portfolio/db";
import { isAdminRequest } from "@/lib/auth";
import {
  getTrashExpiresAt,
  purgeExpiredTrashedPhotos,
} from "@/lib/photo-trash";

export async function GET(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Automatically purge TRASHED photos older than 30 days
    await purgeExpiredTrashedPhotos();

    const [photoRows, linkRows, viewRows] = await Promise.all([
      db.select().from(photos).orderBy(desc(photos.createdAt)),
      db
        .select({
          photoId: albumPhotos.photoId,
          albumId: albums.id,
          albumTitle: albums.title,
        })
        .from(albumPhotos)
        .innerJoin(albums, eq(albumPhotos.albumId, albums.id)),
      db
        .select({
          photoId: analyticsEvents.photoId,
          views: sql<number>`count(*)::int`,
        })
        .from(analyticsEvents)
        .where(
          inArray(analyticsEvents.eventType, ["photo_view", "photo_fullscreen"])
        )
        .groupBy(analyticsEvents.photoId)
        .catch(() => [] as { photoId: string | null; views: number }[]),
    ]);

    const viewsByPhoto = new Map<string, number>();
    for (const vr of viewRows) {
      if (vr.photoId) viewsByPhoto.set(vr.photoId, vr.views);
    }

    const linksByPhoto = new Map<string, { id: string; title: string }[]>();
    for (const link of linkRows) {
      const arr = linksByPhoto.get(link.photoId) ?? [];
      arr.push({ id: link.albumId, title: link.albumTitle });
      linksByPhoto.set(link.photoId, arr);
    }

    const counts = {
      total: 0,
      uploading: 0,
      queued: 0,
      processing: 0,
      ready: 0,
      archived: 0,
      trashed: 0,
      failed: 0,
    };

    const items = photoRows.map((row) => {
      if (row.status === "TRASHED") {
        counts.trashed++;
      } else {
        counts.total++;
        if (row.status === "UPLOADING") counts.uploading++;
        else if (row.status === "QUEUED") counts.queued++;
        else if (row.status === "PROCESSING") counts.processing++;
        else if (row.status === "READY") counts.ready++;
        else if (row.status === "ARCHIVED") counts.archived++;
        else if (row.status === "FAILED") counts.failed++;
      }

      return {
        id: row.id,
        slug: row.slug,
        title: row.title,
        originalFilename: row.originalFilename,
        status: row.status,
        width: row.width,
        height: row.height,
        fileSizeBytes: row.fileSizeBytes,
        luminance: row.luminance,
        dominantHex: row.dominantHex,
        aiCaption: row.aiCaption,
        aiTags: row.aiTags ?? [],
        downloadCount: row.downloadCount,
        viewCount: viewsByPhoto.get(row.id) ?? 0,
        previewUrl: row.r2Variants?.avif640
          ? getPublicAssetUrl(row.r2Variants.avif640)
          : row.r2Variants?.webp640
            ? getPublicAssetUrl(row.r2Variants.webp640)
            : row.r2Variants?.webp1280
              ? getPublicAssetUrl(row.r2Variants.webp1280)
              : null,
        largePreviewUrl: row.r2Variants?.webp2400
          ? getPublicAssetUrl(row.r2Variants.webp2400)
          : row.r2Variants?.avif2400
            ? getPublicAssetUrl(row.r2Variants.avif2400)
            : row.r2Variants?.webp1280
              ? getPublicAssetUrl(row.r2Variants.webp1280)
              : row.r2Variants?.avif1280
                ? getPublicAssetUrl(row.r2Variants.avif1280)
                : row.r2Variants?.webp960
                  ? getPublicAssetUrl(row.r2Variants.webp960)
                  : row.r2Variants?.webp640
                    ? getPublicAssetUrl(row.r2Variants.webp640)
                    : null,
        exif: row.exif ?? null,
        albums: linksByPhoto.get(row.id) ?? [],
        trashExpiresAt:
          row.status === "TRASHED"
            ? getTrashExpiresAt(row.updatedAt).toISOString()
            : null,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    });

    return NextResponse.json({ counts, photos: items });
  } catch (err) {
    console.error("[admin/photos] GET failed:", err);
    return NextResponse.json(
      { error: "Failed to load photos" },
      { status: 500 }
    );
  }
}
