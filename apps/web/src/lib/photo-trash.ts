import { and, eq, inArray, lt } from "drizzle-orm";
import { db, deleteObjects, photos, type PhotoRow } from "@portfolio/db";

export const TRASH_RETENTION_DAYS = 30;
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export function getTrashExpiresAt(trashedAt: Date): Date {
  return new Date(trashedAt.getTime() + TRASH_RETENTION_MS);
}

export function collectPhotoStorageKeys(rows: PhotoRow[]): string[] {
  return rows.flatMap((row) =>
    [
      row.r2StagingKey,
      row.r2OriginalKey,
      row.r2DownloadFullKey,
      row.r2Download4kKey,
      row.r2DownloadWebKey,
      row.r2Variants?.avif640,
      row.r2Variants?.avif1280,
      row.r2Variants?.avif2400,
      row.r2Variants?.webp640,
      row.r2Variants?.webp960,
      row.r2Variants?.webp1280,
      row.r2Variants?.webp2400,
    ].filter((k): k is string => Boolean(k))
  );
}

/**
 * Permanently deletes the given photo rows from PostgreSQL and cleans up their R2 objects.
 */
export async function permanentlyDeletePhotos(rows: PhotoRow[]): Promise<{
  deletedPhotos: number;
  deletedObjects: number;
}> {
  if (rows.length === 0) {
    return { deletedPhotos: 0, deletedObjects: 0 };
  }

  const ids = rows.map((r) => r.id);
  const keys = collectPhotoStorageKeys(rows);

  await db.delete(photos).where(inArray(photos.id, ids));

  try {
    await deleteObjects(keys);
  } catch (storageErr) {
    console.warn("[photo-trash] R2 cleanup warning:", storageErr);
  }

  return { deletedPhotos: rows.length, deletedObjects: keys.length };
}

/**
 * Automatically permanently deletes any TRASHED photos older than 30 days.
 */
export async function purgeExpiredTrashedPhotos(): Promise<number> {
  const cutoff = new Date(Date.now() - TRASH_RETENTION_MS);
  try {
    const expired = await db
      .select()
      .from(photos)
      .where(and(eq(photos.status, "TRASHED"), lt(photos.updatedAt, cutoff)));

    if (expired.length === 0) return 0;

    const { deletedPhotos } = await permanentlyDeletePhotos(expired);
    return deletedPhotos;
  } catch (err) {
    console.warn("[photo-trash] Purge expired check warning:", err);
    return 0;
  }
}
