import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { albumPhotos, albums, db } from "@portfolio/db";
import { isAdminRequest } from "@/lib/auth";
import { generateAlbumShareToken } from "@/lib/album-access";

const PatchAlbumSchema = z.object({
  title: z.string().min(1).max(120).optional(),
  description: z.string().max(400).nullable().optional(),
  coverPhotoId: z.string().uuid().nullable().optional(),
  slideshowIntervalSec: z.number().int().min(2).max(60).optional(),
  sortOrder: z.number().int().optional(),
  photoIds: z.array(z.string().uuid()).optional(),
  isPrivate: z.boolean().optional(),
  accessPassword: z.string().max(80).nullable().optional(),
  regenerateShareToken: z.boolean().optional(),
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
    const body = PatchAlbumSchema.parse(await req.json());

    const [existing] = await db
      .select()
      .from(albums)
      .where(eq(albums.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Album not found" }, { status: 404 });
    }

    const updateValues: Partial<typeof albums.$inferInsert> = {};
    if (body.title !== undefined) updateValues.title = body.title.trim();
    if (body.description !== undefined)
      updateValues.description = body.description?.trim() || null;
    if (body.coverPhotoId !== undefined)
      updateValues.coverPhotoId = body.coverPhotoId;
    if (body.slideshowIntervalSec !== undefined)
      updateValues.slideshowIntervalSec = body.slideshowIntervalSec;
    if (body.sortOrder !== undefined) updateValues.sortOrder = body.sortOrder;

    const nextIsPrivate =
      body.isPrivate !== undefined ? body.isPrivate : existing.isPrivate;
    if (body.isPrivate !== undefined) {
      updateValues.isPrivate = body.isPrivate;
      if (body.isPrivate && !existing.shareToken) {
        updateValues.shareToken = generateAlbumShareToken();
      }
    }
    if (body.accessPassword !== undefined) {
      updateValues.accessPassword = body.accessPassword?.trim() || null;
    }
    if (body.regenerateShareToken && nextIsPrivate) {
      updateValues.shareToken = generateAlbumShareToken();
    }

    let updated = existing;
    if (Object.keys(updateValues).length > 0) {
      const [row] = await db
        .update(albums)
        .set(updateValues)
        .where(eq(albums.id, id))
        .returning();
      if (row) updated = row;
    }

    // Replace photo memberships ONLY for this album (a photo can belong to multiple albums)
    if (body.photoIds !== undefined) {
      const uniqueIds = [...new Set(body.photoIds)];
      await db.delete(albumPhotos).where(eq(albumPhotos.albumId, id));
      if (uniqueIds.length > 0) {
        await db.insert(albumPhotos).values(
          uniqueIds.map((photoId, idx) => ({
            albumId: id,
            photoId,
            sortOrder: idx,
          }))
        );
      }
    }

    return NextResponse.json({ ok: true, album: updated });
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
    const [deleted] = await db
      .delete(albums)
      .where(eq(albums.id, id))
      .returning({ id: albums.id });

    if (!deleted) {
      return NextResponse.json({ error: "Album not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error("[admin/albums] DELETE failed:", err);
    return NextResponse.json(
      { error: "Failed to delete album" },
      { status: 500 }
    );
  }
}
