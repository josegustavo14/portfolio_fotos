import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, photos } from "@portfolio/db";
import { isAdminRequest } from "@/lib/auth";
import { permanentlyDeletePhotos } from "@/lib/photo-trash";

const BulkActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.enum([
      "publish",
      "archive",
      "delete",
      "restore",
      "permanent_delete",
    ]),
    photoIds: z.array(z.string().uuid()).min(1).max(200),
  }),
  z.object({
    action: z.literal("empty_trash"),
  }),
]);

export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = BulkActionSchema.parse(await req.json());

    if (body.action === "empty_trash") {
      const trashedRows = await db
        .select()
        .from(photos)
        .where(eq(photos.status, "TRASHED"));
      const { deletedPhotos, deletedObjects } =
        await permanentlyDeletePhotos(trashedRows);

      return NextResponse.json({
        ok: true,
        action: body.action,
        affected: deletedPhotos,
        deletedObjects,
      });
    }

    const { action, photoIds } = body;

    if (action === "publish") {
      const updated = await db
        .update(photos)
        .set({ status: "READY", updatedAt: new Date() })
        .where(
          and(inArray(photos.id, photoIds), eq(photos.status, "ARCHIVED"))
        )
        .returning({ id: photos.id });

      return NextResponse.json({ ok: true, action, affected: updated.length });
    }

    if (action === "archive") {
      const updated = await db
        .update(photos)
        .set({ status: "ARCHIVED", updatedAt: new Date() })
        .where(and(inArray(photos.id, photoIds), eq(photos.status, "READY")))
        .returning({ id: photos.id });

      return NextResponse.json({ ok: true, action, affected: updated.length });
    }

    if (action === "restore") {
      const updated = await db
        .update(photos)
        .set({ status: "ARCHIVED", updatedAt: new Date() })
        .where(and(inArray(photos.id, photoIds), eq(photos.status, "TRASHED")))
        .returning({ id: photos.id });

      return NextResponse.json({ ok: true, action, affected: updated.length });
    }

    if (action === "delete") {
      // Soft-delete: move to Trash (30-day retention)
      const updated = await db
        .update(photos)
        .set({ status: "TRASHED", updatedAt: new Date() })
        .where(inArray(photos.id, photoIds))
        .returning({ id: photos.id });

      return NextResponse.json({ ok: true, action, affected: updated.length });
    }

    // Permanent delete (DB + R2)
    const rows = await db
      .select()
      .from(photos)
      .where(inArray(photos.id, photoIds));
    const { deletedPhotos, deletedObjects } =
      await permanentlyDeletePhotos(rows);

    return NextResponse.json({
      ok: true,
      action,
      affected: deletedPhotos,
      deletedObjects,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid bulk request";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
