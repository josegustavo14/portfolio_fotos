import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { albumPhotos, db, deleteObjects, photos } from "@portfolio/db";
import { isAdminRequest } from "@/lib/auth";

const PatchPhotoSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  aiCaption: z.string().max(400).nullable().optional(),
  aiTags: z.array(z.string().min(1).max(40)).max(20).optional(),
  albumIds: z.array(z.string().uuid()).optional(),
  requeue: z.boolean().optional(),
  archived: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  try {
    const body = PatchPhotoSchema.parse(await req.json());
    const [existing] = await db
      .select()
      .from(photos)
      .where(eq(photos.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Photo not found" }, { status: 404 });
    }

    const updateValues: Partial<typeof photos.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (body.title !== undefined) updateValues.title = body.title.trim();
    if (body.aiCaption !== undefined)
      updateValues.aiCaption = body.aiCaption?.trim() || null;
    if (body.aiTags !== undefined) {
      updateValues.aiTags = body.aiTags
        .map((t) => t.toLowerCase().replace(/^#/, "").trim())
        .filter(Boolean);
    }
    if (body.requeue && existing.r2StagingKey) {
      updateValues.status = "QUEUED";
    }
    if (body.archived === true && existing.status === "READY") {
      updateValues.status = "ARCHIVED";
    } else if (body.archived === false && existing.status === "ARCHIVED") {
      updateValues.status = "READY";
    }

    await db.update(photos).set(updateValues).where(eq(photos.id, id));

    if (body.albumIds !== undefined) {
      await db.delete(albumPhotos).where(eq(albumPhotos.photoId, id));
      if (body.albumIds.length > 0) {
        await db.insert(albumPhotos).values(
          body.albumIds.map((albumId, idx) => ({
            albumId,
            photoId: id,
            sortOrder: idx,
          }))
        );
      }
    }

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid request";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  try {
    const [existing] = await db
      .select()
      .from(photos)
      .where(eq(photos.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Photo not found" }, { status: 404 });
    }

    const keysToDelete = [
      existing.r2StagingKey,
      existing.r2OriginalKey,
      existing.r2DownloadFullKey,
      existing.r2Download4kKey,
      existing.r2DownloadWebKey,
      existing.r2Variants?.avif640,
      existing.r2Variants?.avif1280,
      existing.r2Variants?.avif2400,
      existing.r2Variants?.webp640,
      existing.r2Variants?.webp960,
      existing.r2Variants?.webp1280,
      existing.r2Variants?.webp2400,
    ].filter((k): k is string => Boolean(k));

    await db.delete(photos).where(eq(photos.id, id));

    // Clean up R2 / MinIO objects in background-safe manner
    try {
      await deleteObjects(keysToDelete);
    } catch (storageErr) {
      console.warn("[admin/photos] R2 cleanup warning:", storageErr);
    }

    return NextResponse.json({
      ok: true,
      id,
      deletedObjects: keysToDelete.length,
    });
  } catch (err) {
    console.error("[admin/photos] DELETE failed:", err);
    return NextResponse.json(
      { error: "Failed to delete photo" },
      { status: 500 }
    );
  }
}
