import { NextResponse } from "next/server";
import { asc, desc } from "drizzle-orm";
import { z } from "zod";
import { albums, albumPhotos, db } from "@portfolio/db";
import { isAdminRequest } from "@/lib/auth";

const CreateAlbumSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(400).optional(),
  coverPhotoId: z.string().uuid().nullable().optional(),
  slideshowIntervalSec: z.number().int().min(2).max(60).optional(),
  sortOrder: z.number().int().optional(),
});

function toSlug(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function GET(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [albumRows, linkRows] = await Promise.all([
      db
        .select()
        .from(albums)
        .orderBy(asc(albums.sortOrder), desc(albums.createdAt)),
      db
        .select({
          albumId: albumPhotos.albumId,
          photoId: albumPhotos.photoId,
        })
        .from(albumPhotos)
        .orderBy(asc(albumPhotos.sortOrder)),
    ]);

    const photoIdsMap = new Map<string, string[]>();
    for (const row of linkRows) {
      const arr = photoIdsMap.get(row.albumId) ?? [];
      arr.push(row.photoId);
      photoIdsMap.set(row.albumId, arr);
    }

    return NextResponse.json({
      albums: albumRows.map((a) => {
        const ids = photoIdsMap.get(a.id) ?? [];
        return {
          id: a.id,
          slug: a.slug,
          title: a.title,
          description: a.description,
          coverPhotoId: a.coverPhotoId,
          slideshowIntervalSec: a.slideshowIntervalSec,
          sortOrder: a.sortOrder,
          photoCount: ids.length,
          photoIds: ids,
          createdAt: a.createdAt.toISOString(),
        };
      }),
    });
  } catch (err) {
    console.error("[admin/albums] GET failed:", err);
    return NextResponse.json(
      { error: "Failed to load albums" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = CreateAlbumSchema.parse(await req.json());
    const baseSlug = toSlug(body.title) || "album";
    const slug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;

    const [created] = await db
      .insert(albums)
      .values({
        slug,
        title: body.title.trim(),
        description: body.description?.trim() || null,
        coverPhotoId: body.coverPhotoId ?? null,
        slideshowIntervalSec: body.slideshowIntervalSec ?? 5,
        sortOrder: body.sortOrder ?? 0,
      })
      .returning();

    return NextResponse.json({ ok: true, album: created }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid request";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
