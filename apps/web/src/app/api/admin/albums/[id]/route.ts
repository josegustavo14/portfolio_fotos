import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { albums, db } from "@portfolio/db";
import { isAdminRequest } from "@/lib/auth";

const PatchAlbumSchema = z.object({
  title: z.string().min(1).max(120).optional(),
  description: z.string().max(400).nullable().optional(),
  coverPhotoId: z.string().uuid().nullable().optional(),
  sortOrder: z.number().int().optional(),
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
    const updateValues: Partial<typeof albums.$inferInsert> = {};
    if (body.title !== undefined) updateValues.title = body.title.trim();
    if (body.description !== undefined)
      updateValues.description = body.description?.trim() || null;
    if (body.coverPhotoId !== undefined)
      updateValues.coverPhotoId = body.coverPhotoId;
    if (body.sortOrder !== undefined) updateValues.sortOrder = body.sortOrder;

    const [updated] = await db
      .update(albums)
      .set(updateValues)
      .where(eq(albums.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Album not found" }, { status: 404 });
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
