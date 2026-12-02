import { NextResponse } from "next/server";
import { asc, desc, sql } from "drizzle-orm";
import { z } from "zod";
import { albums, albumPhotos, db } from "@portfolio/db";
import { isAdminRequest } from "@/lib/auth";

const CreateAlbumSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(400).optional(),
  coverPhotoId: z.string().uuid().nullable().optional(),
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
    const [albumRows, countRows] = await Promise.all([
      db
        .select()
        .from(albums)
        .orderBy(asc(albums.sortOrder), desc(albums.createdAt)),
      db
        .select({
          albumId: albumPhotos.albumId,
          count: sql<number>`count(*)::int`,
        })
        .from(albumPhotos)
        .groupBy(albumPhotos.albumId),
    ]);

    const countMap = new Map<string, number>();
    for (const c of countRows) {
      countMap.set(c.albumId, c.count);
    }

    return NextResponse.json({
      albums: albumRows.map((a) => ({
        id: a.id,
        slug: a.slug,
        title: a.title,
        description: a.description,
        coverPhotoId: a.coverPhotoId,
        sortOrder: a.sortOrder,
        photoCount: countMap.get(a.id) ?? 0,
        createdAt: a.createdAt.toISOString(),
      })),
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
        sortOrder: body.sortOrder ?? 0,
      })
      .returning();

    return NextResponse.json({ ok: true, album: created }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid request";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
