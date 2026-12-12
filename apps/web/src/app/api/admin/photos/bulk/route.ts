import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, deleteObjects, photos } from "@portfolio/db";
import { isAdminRequest } from "@/lib/auth";

const BulkActionSchema = z.object({
  action: z.enum(["publish", "archive", "delete"]),
  photoIds: z.array(z.string().uuid()).min(1).max(200),
});

export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { action, photoIds } = BulkActionSchema.parse(await req.json());

    if (action === "publish") {
      const updated = await db
        .update(photos)
        .set({ status: "READY", updatedAt: new Date() })
        .where(
          and(inArray(photos.id, photoIds), eq(photos.status, "ARCHIVED"))
        )
        .returning({ id: photos.id });

      return NextResponse.json({
        ok: true,
        action,
        affected: updated.length,
      });
    }

    if (action === "archive") {
      const updated = await db
        .update(photos)
        .set({ status: "ARCHIVED", updatedAt: new Date() })
        .where(and(inArray(photos.id, photoIds), eq(photos.status, "READY")))
        .returning({ id: photos.id });

      return NextResponse.json({
        ok: true,
        action,
        affected: updated.length,
      });
    }

    // Bulk permanent delete (DB + Cloudflare R2)
    const rows = await db
      .select()
      .from(photos)
      .where(inArray(photos.id, photoIds));

    if (rows.length === 0) {
      return NextResponse.json({
        ok: true,
        action,
        affected: 0,
        deletedObjects: 0,
      });
    }

    const keysToDelete = rows.flatMap((row) =>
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

    await db.delete(photos).where(inArray(photos.id, photoIds));

    try {
      await deleteObjects(keysToDelete);
    } catch (storageErr) {
      console.warn("[admin/photos/bulk] R2 cleanup warning:", storageErr);
    }

    return NextResponse.json({
      ok: true,
      action,
      affected: rows.length,
      deletedObjects: keysToDelete.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid bulk request";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
